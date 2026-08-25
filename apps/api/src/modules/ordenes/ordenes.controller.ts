import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { OrdenesService, ORDENES_DE_ORDENES, OrdenDeOrdenes } from './ordenes.service';
import { CrearOrdenDto } from './dto/crear-orden.dto';
import { ConsumirRepuestosDto } from './dto/consumir-repuestos.dto';
import { AsignarMecanicosDto } from './dto/asignar-mecanicos.dto';
import { AgregarRepuestoDto, AgregarServicioDto } from './dto/agregar-linea.dto';

import { RegistrarActividadDto } from './dto/registrar-actividad.dto';

import { CambiarEstadoOrdenDto } from './dto/cambiar-estado-orden.dto';
import { RequierePermiso } from '../auth/requiere-permiso.decorator';
import { UsuarioActual, UsuarioDeLaPeticion } from '../auth/usuario-actual.decorator';
import { direccionIpDe } from '../../common/direccion-ip';
import { ApiOperation, ApiTags, ApiQuery } from '@nestjs/swagger';
import { ApiErrorDeConflicto, ApiErrorNoEncontrado, ApiErroresDeSesion, ApiErrorDeValidacion } from '../../common/swagger/decoradores';

/**
 * Órdenes de trabajo (#65).
 *
 * **Los permisos `ordenes/*` ya existían en el catálogo** desde el #22 —al contrario de los de
 * cotizaciones, que el #60 tuvo que crear—, pero **no estaban asignados a ningún rol operativo**:
 * `sql/procedimientos/ordenes.sql` los asigna a los roles que ya pueden registrar diagnósticos. Es la
 * lección del #44: una clave en `Permisos` sin fila en `PermisosXRoles` da 403 hasta al administrador.
 */
@ApiTags('Órdenes de trabajo')
@ApiErroresDeSesion()
@Controller('ordenes')
export class OrdenesController {
    constructor(private readonly ordenesService: OrdenesService) {}

    @RequierePermiso('ordenes/consultar')
    @ApiOperation({ summary: 'Listar órdenes de trabajo', description: 'Filtra por estado y prioridad. Cada orden trae sus servicios, sus repuestos y su historial de estados.' })
    @ApiQuery({ name: 'clienteId', required: false, type: String })
    @ApiQuery({ name: 'vehiculoId', required: false, type: String })
    @ApiQuery({ name: 'cotizacionId', required: false, type: String })
    @ApiQuery({ name: 'estadoOrdenId', required: false, type: String })
    @ApiQuery({ name: 'prioridad', required: false, type: String })
    @ApiQuery({ name: 'desde', required: false, type: String })
    @ApiQuery({ name: 'hasta', required: false, type: String })
    /*
     * `required: false` en todos: sin eso **Swagger los marca obligatorios** y la documentación miente.
     * Lo aprendimos montando la documentación del API.
     */
    @ApiQuery({ name: 'empleadoId', required: false, type: String, description: 'Mecánico **asignado** a la orden. Es el filtro que usa el atajo «mis órdenes» del criterio 4.' })
    @ApiQuery({ name: 'busqueda', required: false, type: String })
    @ApiQuery({ name: 'pagina', required: false, type: String })
    @ApiQuery({ name: 'tamanioPagina', required: false, type: String })
    @ApiQuery({ name: 'orden', required: false, type: String, enum: ORDENES_DE_ORDENES })
    @Get()
    listar(
        @Query('clienteId') clienteId?: string,
        @Query('vehiculoId') vehiculoId?: string,
        @Query('cotizacionId') cotizacionId?: string,
        @Query('estadoOrdenId') estadoOrdenId?: string,
        @Query('prioridad') prioridad?: string,
        @Query('desde') desde?: string,
        @Query('hasta') hasta?: string,
        @Query('empleadoId') empleadoId?: string,
        @Query('busqueda') busqueda?: string,
        @Query('pagina') pagina?: string,
        @Query('tamanioPagina') tamanioPagina?: string,
        @Query('orden') orden?: string
    ) {
        const filtros = {
            clienteId: clienteId ? Number(clienteId) : undefined,
            vehiculoId: vehiculoId ? Number(vehiculoId) : undefined,
            cotizacionId: cotizacionId ? Number(cotizacionId) : undefined,
            estadoOrdenId: estadoOrdenId ? Number(estadoOrdenId) : undefined,
            prioridad,
            desde,
            hasta,
            empleadoId: empleadoId ? Number(empleadoId) : undefined
        };

        /*
         * #292: con `pagina`/`tamanioPagina`/`orden`/`busqueda` la respuesta pasa a
         * `{ items, total }`, resuelto por `sp_OrdenesTrabajo_Listar` con `OFFSET/FETCH`. Sin
         * ellos, el arreglo de siempre — otras pantallas (cotizaciones, garantías) siguen
         * consumiéndolo así.
         */
        if (pagina || tamanioPagina || orden || busqueda) {
            return this.ordenesService.listarPaginado({
                ...filtros,
                busqueda,
                pagina: pagina ? Number(pagina) : undefined,
                tamanioPagina: tamanioPagina ? Number(tamanioPagina) : undefined,
                orden: (ORDENES_DE_ORDENES as readonly string[]).includes(orden ?? '') ? (orden as OrdenDeOrdenes) : undefined
            });
        }

        return this.ordenesService.listar(filtros);
    }

    /**
     * El desplegable del criterio 1 del #67.
     *
     * **`catalogos/mecanicos` y no `mecanicos`**: una ruta de un solo segmento competiría con
     * `GET /ordenes/:id` y `ParseIntPipe` rebotaría con un 400 según el orden de declaración. El
     * prefijo la saca del camino para siempre.
     */
    @RequierePermiso('ordenes/consultar')
    @ApiOperation({
        summary: 'Listar los mecánicos asignables',
        description:
            'Empleados activos con especialidad — **el mismo filtro que usa la agenda de citas (#49)**, porque «mecánico» no es un dato del esquema sino una convención. `asignado` marca los que ya están en la orden que se pase en `ordenTrabajoId`.'
    })
    @ApiQuery({ name: 'ordenTrabajoId', required: false, type: String })
    @Get('catalogos/mecanicos')
    listarMecanicos(@Query('ordenTrabajoId') ordenTrabajoId?: string) {
        return this.ordenesService.listarMecanicos(ordenTrabajoId ? Number(ordenTrabajoId) : undefined);

    }

    /**
     * Los dos desplegables del detalle (#68).
     *
     * **`catalogos/lineas` y no `lineas`**: una ruta de un solo segmento competiría con

     * El desplegable del criterio 1 del #71.
     *
     * **`catalogos/estados` y no `estados`**: una ruta de un solo segmento competiría con
     * `GET /ordenes/:id` y `ParseIntPipe` rebotaría con un 400 según el orden de declaración.
     */
    @RequierePermiso('ordenes/consultar')
    @ApiOperation({
        summary: 'Listar el catálogo de servicios y productos',
        description: 'Los dos desplegables del detalle, en una llamada. Cada producto trae su **existencia sumada entre bodegas** (criterio 2 del #68), para que la cantidad se escriba sabiendo cuánto hay.'
    })
    @Get('catalogos/lineas')
    listarCatalogoDeLineas() {
        return this.ordenesService.listarCatalogoDeLineas();
    }

    /** El catálogo de estados (#71, criterio 1): **los ids salen del servidor**, no de una constante. */
    @RequierePermiso('ordenes/consultar')
    @ApiOperation({
        summary: 'Listar los diez estados de la orden',
        description: 'El catálogo **desde el servidor**: los ids arrancan en 1002, así que una constante del front numerada 1..10 consultaría estados que no existen (§11.5 de la guía técnica).'
    })
    @Get('catalogos/estados')
    listarEstados() {
        return this.ordenesService.listarEstados();
    }

    @RequierePermiso('ordenes/consultar')
    @ApiOperation({ summary: 'Obtener una orden de trabajo', description: 'Con el trabajo autorizado y la línea de tiempo de sus cambios de estado.' })
    @Get(':id')
    obtener(@Param('id', ParseIntPipe) id: number) {
        return this.ordenesService.obtener(id);
    }

    /**
     * Alta (#65). El consecutivo, el estado `'Registrada'` y el primer registro del historial los pone
     * el procedimiento.
     *
     * **El cliente no viaja en el cuerpo**: se deriva del vehículo (§2.c).
     */
    @RequierePermiso('ordenes/registrar')
    @ApiOperation({ summary: 'Generar una orden de trabajo', description: 'Nace en Registrada, con su código consecutivo y el primer registro del historial, todo en una transacción. El cliente se deriva del vehículo, así que no se puede registrar una orden cuyo cliente no sea el dueño del carro. Hoy toda orden exige una cotización: OrdenesTrabajo.CotizacionID no admite nulos en el esquema actual, y el parámetro ya está preparado para ser opcional el día que eso cambie.' })
    @Post()
    crear(@Body() datos: CrearOrdenDto, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.ordenesService.crear(datos, actual.usuarioId, direccionIpDe(peticion));
    }

    /**
     * Aprobación (#66). `POST` y no `PATCH`: aprobar es **una acción de negocio**, como en el #57 y el
     * #62, no la edición de un campo.
     *
     * `ordenes/aprobar` **ya estaba en el catálogo y asignado** a Administrador y Supervisor (§2.c del
     * #66): es la excepción de la serie, no hay nada que sembrar. Y significa que **el Mecánico no
     * puede aprobar su propia orden**, que es justo lo que el criterio 1 quiere.
     *
     * Sin cuerpo: la observación del historial la pone el procedimiento.
     */
    @RequierePermiso('ordenes/aprobar')
    @ApiOperation({
        summary: 'Aprobar una orden de trabajo',
        description:
            'Deja la orden en `Aprobada` y anota el cambio en su historial, en la misma transacción. Se aprueba desde `Registrada` o desde `Pendiente de aprobación`: el primero es el estado en el que nace la orden (#65) y sin él el botón no se podría usar nunca.'
    })
    @ApiErrorNoEncontrado('La orden de trabajo no existe.')
    @ApiErrorDeConflicto('La orden no está en un estado que admita la aprobación —incluye el segundo intento sobre la misma orden—.')
    @Post(':id/aprobar')
    aprobar(@Param('id', ParseIntPipe) id: number, @UsuarioActual() actual: UsuarioDeLaPeticion, @Req() peticion: Request) {
        return this.ordenesService.aprobar(id, actual.usuarioId, direccionIpDe(peticion));
    }

    /**
     * Asignación de mecánicos (#67, criterios 1, 2, 4 y 5).
     *
     * **`PATCH` y aditivo**: la lista agrega mecánicos, no reemplaza la asignación completa. La misma
     * tabla guarda las horas trabajadas, así que un reemplazo borraría actividad que nadie pidió
     * borrar — quitar es el `DELETE` de abajo, y tiene su propia confirmación.
     *
     * Pide `ordenes/registrar` y no una clave nueva: asignar mecánicos es parte de administrar la
     * orden, y agregar una clave al catálogo sin asignarla a un rol da 403 hasta al administrador
     * (§7.2 de la guía).
     */
    @RequierePermiso('ordenes/registrar')
    @ApiOperation({
        summary: 'Asignar mecánicos a una orden',
        description:
            'Aditivo: agrega los empleados que falten y **no duplica** los que ya están. Un solo empleado inactivo rechaza toda la petición, para que la pantalla nunca diga «asignados» sobre gente que no quedó asignada.'
    })
    @ApiErrorDeValidacion()
    @ApiErrorNoEncontrado('La orden de trabajo no existe.')
    @ApiErrorDeConflicto('El empleado está inactivo, o la orden está finalizada, facturada, entregada o cancelada.')
    @Patch(':id/mecanicos')
    asignarMecanicos(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: AsignarMecanicosDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.ordenesService.asignarMecanicos(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }

    /**
     * Retiro de un mecánico (#67, criterios 3 y 4).
     *
     * `?confirmar=true` es **la advertencia del criterio 3 convertida en regla**: sin ella, una
     * asignación con actividad responde 409 con el literal en vez de tocar la fila. Una advertencia
     * que sólo vive en la pantalla la evade un `curl`.
     *
     * Con la confirmación la fila **no se borra**: se marca `Cancelada` (catálogo
     * `EstadosActividadesOrdenesTrabajo`, alineado con el esquema oficial en la fase 2) y conserva las
     * horas, que el #69 suma al costo de la orden.
     */
    @RequierePermiso('ordenes/registrar')
    @ApiOperation({
        summary: 'Quitar un mecánico de una orden',
        description:
            'Sin actividad registrada, la asignación se borra. Con actividad exige `confirmar=true` y entonces **marca la fila como retirada en vez de borrarla**, para no perder las horas trabajadas ni su costo.'
    })
    @ApiQuery({ name: 'confirmar', required: false, type: String, description: 'La confirmación del criterio 3. `true` para continuar cuando el mecánico ya registró actividad.' })
    @ApiErrorNoEncontrado('La orden no existe, o el mecánico no está asignado a ella.')
    @ApiErrorDeConflicto('El mecánico ya registró actividad y falta la confirmación, o la orden está en un estado final.')
    @Delete(':id/mecanicos/:empleadoId')
    quitarMecanico(
        @Param('id', ParseIntPipe) id: number,
        @Param('empleadoId', ParseIntPipe) empleadoId: number,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request,
        @Query('confirmar') confirmar?: string
    ) {
        return this.ordenesService.quitarMecanico(id, empleadoId, confirmar === 'true', actual.usuarioId, direccionIpDe(peticion));

    }

    /**
     * Agregar mano de obra (#68, criterios 1, 3 y 5).
     *
     * **El precio no viaja en el cuerpo**: el DTO no lo declara y el `ValidationPipe` responde 400 si
     * llega. El procedimiento lo lee del catálogo y lo congela en la línea (criterio 3).
     */
    @RequierePermiso('ordenes/registrar')
    @ApiOperation({
        summary: 'Agregar un servicio a la orden',
        description:
            'El **precio lo pone el servidor** leyéndolo del catálogo, y queda congelado en la línea: si el catálogo cambia después, la orden no se mueve. Mandar `precioUnitario` en el cuerpo devuelve 400. Si el servicio ya está en la orden, **suma la cantidad** conservando el precio original.'
    })
    @ApiErrorDeValidacion()
    @ApiErrorNoEncontrado('La orden de trabajo no existe.')
    @ApiErrorDeConflicto('La orden está finalizada, facturada, entregada o cancelada.')
    @Post(':id/servicios')
    agregarServicio(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: AgregarServicioDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.ordenesService.agregarServicio(id, datos, actual, direccionIpDe(peticion));
    }

    /**
     * Agregar un repuesto (#68, criterios 2, 3, 4 y 5).
     *
     * La autorización del criterio 4 **no está en el cuerpo**: se resuelve con el permiso
     * `inventario/autorizar-negativo` del usuario que opera. Una bandera que manda el cliente la
     * mandaría cualquiera.
     *
     * **Agregar la línea no descuenta inventario**: eso es el #70. Si este endpoint descontara, el #70
     * descontaría dos veces.
     */
    @RequierePermiso('ordenes/registrar')
    @ApiOperation({
        summary: 'Agregar un repuesto a la orden',
        description:
            'Como el de servicios, más el criterio 4: si la cantidad supera la **existencia sumada entre bodegas**, responde 409 con `La cantidad supera la existencia disponible.` salvo que el usuario tenga `inventario/autorizar-negativo`. **No toca las existencias**: descontar es el #70.'
    })
    @ApiErrorDeValidacion()
    @ApiErrorNoEncontrado('La orden de trabajo no existe.')
    @ApiErrorDeConflicto('La cantidad supera la existencia y falta la autorización, o la orden está en un estado terminal.')
    @Post(':id/repuestos')
    agregarRepuesto(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: AgregarRepuestoDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.ordenesService.agregarRepuesto(id, datos, actual, direccionIpDe(peticion));
    }

    /**
     * Quitar una línea (#68).
     *
     * **El criterio 6 no nombra los `_Eliminar`**, pero una pantalla que agrega y no quita no sirve:
     * la línea equivocada se corrige quitándola. Dicho en el PR.
     */
    @RequierePermiso('ordenes/registrar')
    @ApiOperation({ summary: 'Quitar un servicio de la orden', description: 'El id es el de la **línea**, no el del servicio, y tiene que pertenecer a la orden.' })
    @ApiErrorNoEncontrado('La orden no existe, o la línea no pertenece a esta orden.')
    @ApiErrorDeConflicto('La orden está en un estado terminal.')
    @Delete(':id/servicios/:lineaId')
    quitarServicio(
        @Param('id', ParseIntPipe) id: number,
        @Param('lineaId', ParseIntPipe) lineaId: number,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.ordenesService.quitarServicio(id, lineaId, actual, direccionIpDe(peticion));
    }

    @RequierePermiso('ordenes/registrar')
    @ApiOperation({
        summary: 'Quitar un repuesto de la orden',
        description: 'No devuelve nada al inventario porque agregar la línea no descontó: el descuento es el #70.'
    })
    @ApiErrorNoEncontrado('La orden no existe, o la línea no pertenece a esta orden.')
    @ApiErrorDeConflicto('La orden está en un estado terminal.')
    @Delete(':id/repuestos/:lineaId')
    quitarRepuesto(
        @Param('id', ParseIntPipe) id: number,
        @Param('lineaId', ParseIntPipe) lineaId: number,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.ordenesService.quitarRepuesto(id, lineaId, actual, direccionIpDe(peticion));
    }

    /**
     * Registro de actividad y horas (#69).
     *
     * Pide `ordenes/registrar` —la capacidad— y **la pertenencia va aparte**: el criterio 5 no es un
     * permiso, es una relación entre el usuario y el registro, y la resuelve el procedimiento. Un
     * mecánico con la clave puede registrar horas, pero **sólo en sus órdenes**.
     *
     * `POST` y no `PATCH` aunque adentro sea un `UPDATE`: para el usuario es «registrar mi actividad»,
     * no «editar un campo de una fila».
     */
    @RequierePermiso('ordenes/registrar')
    @ApiOperation({
        summary: 'Registrar la actividad y las horas de un mecánico',
        description:
            '**Actualiza la fila de la asignación** (#67) en vez de insertar otra: el esquema puso la asignación y la actividad en la misma fila, así que un mecánico tiene una actividad por orden. Un mecánico sólo puede registrar **la suya y en órdenes que tiene asignadas**; con `ordenes/aprobar` se puede registrar la de otro. El costo de la mano de obra entra en el total de la orden, que **se calcula** —no hay columna—.'
    })
    @ApiErrorDeValidacion('Fechas invertidas, horas menores o iguales a cero, o estado de actividad fuera de la lista.')
    @ApiErrorNoEncontrado('La orden de trabajo no existe.')
    @Post(':id/actividad')
    registrarActividad(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: RegistrarActividadDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.ordenesService.registrarActividad(id, datos, actual, direccionIpDe(peticion));
    }

    /**
     * Consumo de repuestos (#70).
     *
     * **Sin cuerpo**: consume **todo lo que falte** de la orden. Pedir las líneas permitiría consumir
     * media orden dos veces y volvería la idempotencia del §2.e mucho más frágil; el procedimiento ya
     * sabe qué falta porque lo deriva de los movimientos.
     *
     * La autorización del criterio 2 **no viaja acá**: la resuelve el servicio con los permisos de la
     * sesión.
     */
    @RequierePermiso('ordenes/registrar')
    @ApiOperation({
        summary: 'Consumir los repuestos de la orden y descontar el inventario',
        description:
            'Descuenta las líneas **que falten** —consumir dos veces no descuenta dos veces— y registra un movimiento `Uso en orden de trabajo` por producto, con existencia anterior y posterior, **todo en una transacción**. Sin existencia suficiente responde `La existencia disponible es insuficiente.` salvo que el usuario tenga `inventario/autorizar-negativo`. La respuesta trae la existencia actualizada y **la señal de existencia mínima**, que hoy se muestra pero **no se persiste** (la alerta es el #91).'
    })
    @ApiErrorNoEncontrado('La orden de trabajo no existe.')
    @ApiErrorDeConflicto('La existencia disponible es insuficiente, o falta configuración de inventario.')
    @Post(':id/consumos')
    consumirRepuestos(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: ConsumirRepuestosDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.ordenesService.consumirRepuestos(id, datos, actual, direccionIpDe(peticion));
    }

    /**
     * El historial de la pestaña (#71, criterio 4), con **el estado anterior derivado**.
     */
    @RequierePermiso('ordenes/consultar')
    @ApiOperation({
        summary: 'Historial de estados de la orden',
        description:
            'Orden cronológico con usuario, fecha, hora, **estado anterior y nuevo** y observación. El anterior **se deriva** con `LAG`: la tabla guarda un solo estado por fila, y guardarlo duplicado permitiría que las dos versiones se contradigan. El orden desempata por id, porque dos cambios del mismo segundo dejarían el anterior equivocado.'
    })
    @ApiErrorNoEncontrado('La orden de trabajo no existe.')
    @Get(':id/historial')
    listarHistorial(@Param('id', ParseIntPipe) id: number) {
        return this.ordenesService.listarHistorial(id);
    }

    /**
     * Cambio de estado (#71).
     *
     * `PATCH` porque es **la edición de un campo con reglas**, a diferencia de aprobar (#66) o entregar
     * (#76), que son acciones de negocio con su propio `POST`.
     *
     * Y este endpoint **rechaza `'Aprobada'` y `'Entregada'`** a propósito: si los aceptara, el permiso
     * y la confirmación de esos dos tiquetes se evadirían con una línea de `curl`.
     */
    @RequierePermiso('ordenes/registrar')
    @ApiOperation({
        summary: 'Cambiar el estado de la orden',
        description:
            'La observación es **obligatoria** (criterio 2) aunque la columna admita nulos. La máquina de transiciones vive en el procedimiento. **`Aprobada` y `Entregada` se rechazan**: tienen su propia acción (#66 y #76), y aceptarlas acá evadiría su permiso y su confirmación. `Entregada` y `Cancelada` son terminales.'
    })
    @ApiErrorDeValidacion('Falta la observación, o el estado indicado no existe.')
    @ApiErrorNoEncontrado('La orden de trabajo no existe.')
    @ApiErrorDeConflicto('La transición no está permitida desde el estado actual, o el destino tiene su propia acción.')
    @Patch(':id/estado')
    cambiarEstado(
        @Param('id', ParseIntPipe) id: number,
        @Body() datos: CambiarEstadoOrdenDto,
        @UsuarioActual() actual: UsuarioDeLaPeticion,
        @Req() peticion: Request
    ) {
        return this.ordenesService.cambiarEstado(id, datos, actual.usuarioId, direccionIpDe(peticion));
    }
}
