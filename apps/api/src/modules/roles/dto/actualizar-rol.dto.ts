/*
 * `OmitType` y `PartialType` de **@nestjs/swagger**: hacen lo mismo que los de
 * `@nestjs/mapped-types` con los validadores **y además heredan la documentación** del DTO de
 * alta. Con los otros, este DTO aparecía en la página de la API como un objeto sin campos.
 */
import { OmitType, PartialType } from '@nestjs/swagger';
import { CrearRolDto } from './crear-rol.dto';

/**
 * Todos los campos opcionales **menos `activo`, que este PATCH ya no acepta** (#36).
 *
 * El estado tiene un solo camino desde la #36: `PATCH /roles/:id/estado`, que va por
 * `sp_Roles_CambiarEstado`. Si siguiera viajando por acá habría que repetir la regla del
 * criterio 5 —no desactivar el rol propio— en los dos lugares, y el día que alguien
 * agregue un tercer camino se olvida (trampa 2).
 *
 * El `whitelist: true` con `forbidNonWhitelisted: true` del `ValidationPipe` global hace
 * que mandar `activo` acá responda 400 en vez de ignorarlo en silencio: el cliente se
 * entera de que el cambio no se aplicó.
 */
export class ActualizarRolDto extends PartialType(OmitType(CrearRolDto, ['activo'] as const)) {}
