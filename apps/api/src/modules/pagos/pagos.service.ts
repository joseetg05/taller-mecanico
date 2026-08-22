import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BitacorasService } from '../bitacoras/bitacoras.service';
import { FacturasService } from '../facturas/facturas.service';
import { RegistrarPagoDto } from './dto/pago.dto';
import {
    ACCION_DISCREPANCIA,
    ACCION_PAGO_REGISTRADO,
    MENSAJE_DISCREPANCIA_DE_SALDO,
    MENSAJE_FACTURA_ANULADA,
    MENSAJE_FACTURA_INEXISTENTE,
    MENSAJE_FORMA_INVALIDA,
    MENSAJE_MONTO_DE_FORMA,
    MENSAJE_MONTO_INVALIDO,
    MENSAJE_MONTO_SUPERA_SALDO,
    MENSAJE_SIN_FORMAS,
    MENSAJE_SUMA_NO_COINCIDE,
    MENSAJE_USUARIO_INEXISTENTE,
    MODULO_BITACORA
} from './mensajes';

/** SQL Server **descarta el desplazamiento** al convertir a `datetime2` (§11.3). */
const aUtc = (valor: string): string => new Date(valor).toISOString();

function mensajeDelProcedimiento(error: unknown): string | undefined {
    const { message, originalError } = error as { message?: string; originalError?: { message?: string } };

    return originalError?.message ?? message?.replace(/^Error:\s*/, '');
}

/** Misma forma que la que ya devuelve compras: el front tiene un solo tipo `FormaDePago`. */
/**
 * El cuadre de una factura (#112, criterios 1, 2 y 5).
 *
 * Trae **el saldo guardado y el calculado**: si difieren, la pantalla lo advierte en vez de elegir uno.
 */
export interface CuadreDeFactura {
    facturaId: number;
    codigo: string;
    facturado: number;
    pagado: number;
    saldoAlmacenado: number;
    saldoCalculado: number;
    cantidadPagos: number;
    estado: string | null;
    hayDiscrepancia: boolean;
    /** El literal del aviso, o `null` si cuadra. */
    aviso: string | null;
}

export interface FormaPagoDisponible {
    formaPagoId: number;
    nombre: string;
}

/**
 * Pagos (#111 al #113).
 *
 * **Este servicio no calcula el saldo.** El saldo y el estado de la factura los escribe
 * `sp_Facturas_ActualizarEstadoYSaldo` (#107), al que el procedimiento de inserción llama dentro de su
 * propia transacción. Acá sólo se cobra y se vuelve a leer la factura desde la API (#111 §2.f: restar en
 * el estado local es cómo se inventa un saldo).
 */
@Injectable()
export class PagosService {
    constructor(
        private readonly dataSource: DataSource,
        private readonly bitacoras: BitacorasService,
        private readonly facturas: FacturasService
    ) {}

    async listarFormasDePago(): Promise<FormaPagoDisponible[]> {
        const filas: { FormaPagoID: number; Nombre: string }[] = await this.ejecutar('EXEC sp_FormasPago_ListarActivas', []);

        return filas.map((fila) => ({ formaPagoId: fila.FormaPagoID, nombre: fila.Nombre }));
    }

    /**
     * Registra el cobro y **devuelve la factura recargada**, con su saldo y estado nuevos.
     *
     * Devolver la factura entera y no un `{ ok: true }` es lo que evita el defecto de §2.f: la pantalla
     * no tiene que restar nada por su cuenta.
     */
    async registrar(facturaId: number, datos: RegistrarPagoDto, usuarioId: number, direccionIp: string | null) {
        await this.ejecutar(
            'EXEC sp_PagosFacturas_Insertar @FacturaID = @0, @Monto = @1, @UsuarioRecibeID = @2, @Formas = @3, @FechaHora = @4, @Observaciones = @5',
            [
                facturaId,
                datos.monto,
                usuarioId,
                JSON.stringify(datos.formas),
                datos.fechaHora ? aUtc(datos.fechaHora) : null,
                datos.observaciones ?? null
            ]
        );

        const factura = await this.facturas.obtener(facturaId);

        /*
         * **Best-effort** (§7.4): el pago deja sus propias filas en `PagosFacturas` con monto, forma,
         * referencia, fecha y usuario. Perder la bitácora no deja el hecho huérfano.
         */
        await this.bitacoras.registrar({
            usuarioId,
            direccionIp,
            modulo: MODULO_BITACORA,
            accion: ACCION_PAGO_REGISTRADO,
            tipoOperacion: 'INSERT',
            tablaAfectada: 'PagosFacturas',
            registroAfectadoId: facturaId,
            valoresNuevos: JSON.stringify({ factura: factura.codigo, monto: datos.monto, formas: datos.formas.length }),
            /* `varchar(300)` y CP1252: se recorta contando el prefijo y se escribe `->`, nunca la flecha (§11.7). */
            descripcion: `${ACCION_PAGO_REGISTRADO} ${factura.codigo}: ${datos.monto} en ${datos.formas.length} forma(s), saldo -> ${factura.saldoPendiente}.`.slice(0, 300)
        });

        return factura;
    }

    /**
     * #112 — el cuadre. **Sólo lectura**: `sp_Facturas_CalcularSaldo` no escribe.
     *
     * Cuando hay discrepancia se registra en bitácora *best-effort*: un síntoma que sólo aparece en
     * pantalla se pierde, y este chequeo existe justamente para atrapar errores del #107 y del #111.
     */
    async obtenerCuadre(facturaId: number, usuarioId: number, direccionIp: string | null): Promise<CuadreDeFactura> {
        const filas: {
            FacturaID: number;
            Codigo: string;
            Facturado: number;
            Pagado: number;
            SaldoAlmacenado: number;
            SaldoCalculado: number;
            CantidadPagos: number;
            Estado: string | null;
            HayDiscrepancia: boolean;
        }[] = await this.ejecutar('EXEC sp_Facturas_CalcularSaldo @FacturaID = @0', [facturaId]);

        if (filas.length === 0) {
            throw new NotFoundException(MENSAJE_FACTURA_INEXISTENTE);
        }

        const fila = filas[0];
        const hayDiscrepancia = Boolean(fila.HayDiscrepancia);

        if (hayDiscrepancia) {
            await this.bitacoras.registrar({
                usuarioId,
                direccionIp,
                modulo: MODULO_BITACORA,
                accion: ACCION_DISCREPANCIA,
                tipoOperacion: null,
                tablaAfectada: 'Facturas',
                registroAfectadoId: facturaId,
                valoresNuevos: JSON.stringify({ guardado: Number(fila.SaldoAlmacenado), calculado: Number(fila.SaldoCalculado) }),
                /* `varchar(300)` y CP1252: se recorta contando el prefijo y se escribe `->`, nunca la flecha (§11.7). */
                descripcion: `${ACCION_DISCREPANCIA} ${fila.Codigo}: guardado ${Number(fila.SaldoAlmacenado)} -> calculado ${Number(fila.SaldoCalculado)}.`.slice(0, 300)
            });
        }

        return {
            facturaId: fila.FacturaID,
            codigo: fila.Codigo,
            facturado: Number(fila.Facturado),
            pagado: Number(fila.Pagado),
            saldoAlmacenado: Number(fila.SaldoAlmacenado),
            saldoCalculado: Number(fila.SaldoCalculado),
            cantidadPagos: Number(fila.CantidadPagos),
            estado: fila.Estado ?? null,
            hayDiscrepancia,
            aviso: hayDiscrepancia ? MENSAJE_DISCREPANCIA_DE_SALDO : null
        };
    }

    private async ejecutar<T>(sentencia: string, parametros: unknown[]): Promise<T> {
        try {
            return (await this.dataSource.query(sentencia, parametros)) as T;
        } catch (error) {
            throw this.traducir(error);
        }
    }

    /** Los `520xx` del módulo (§4.3 de la guía). */
    private traducir(error: unknown): unknown {
        const { number: numero } = error as { number?: number };
        const message = mensajeDelProcedimiento(error);

        if (numero === 52001) {
            return new BadRequestException(message ?? MENSAJE_MONTO_INVALIDO);
        }

        if (numero === 52002) {
            return new BadRequestException(message ?? MENSAJE_SIN_FORMAS);
        }

        if (numero === 52003) {
            return new BadRequestException(message ?? MENSAJE_MONTO_DE_FORMA);
        }

        if (numero === 52004) {
            return new BadRequestException(message ?? MENSAJE_FORMA_INVALIDA);
        }

        /* Criterio 3. **400**: el dato está mal armado y hay que corregirlo. */
        if (numero === 52005) {
            return new BadRequestException(message ?? MENSAJE_SUMA_NO_COINCIDE);
        }

        if (numero === 52006) {
            return new NotFoundException(message ?? MENSAJE_USUARIO_INEXISTENTE);
        }

        if (numero === 52007) {
            return new NotFoundException(message ?? MENSAJE_FACTURA_INEXISTENTE);
        }

        /* **409**: la factura existe y el monto es válido; lo que no admite pagos es su estado. */
        if (numero === 52008) {
            return new ConflictException(message ?? MENSAJE_FACTURA_ANULADA);
        }

        /*
         * Criterio 4. **409** y no 400: el monto puede estar perfectamente bien escrito; lo que no
         * admite la operación es el saldo que hay ahora. «Arreglá el dato» es 400; «no en este
         * momento» es 409 (§4.3).
         */
        if (numero === 52009) {
            return new ConflictException(message ?? MENSAJE_MONTO_SUPERA_SALDO);
        }

        if (numero === 52010) {
            return new NotFoundException(message ?? MENSAJE_FACTURA_INEXISTENTE);
        }

        return error;
    }
}
