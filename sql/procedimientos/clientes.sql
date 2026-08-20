/* ============================================================
   Procedimientos almacenados de `Clientes` (#40, #41, #42 y #43)

   Toda escritura sobre `Clientes` pasa por acá: la API no emite
   INSERT, UPDATE ni DELETE directos (RNF-004, criterio 6 de los
   cuatro tiquetes del módulo).

   Los parámetros son siempre parámetros: no hay SQL dinámico por
   concatenación en ningún procedimiento de este archivo.

   Ejecutar DESPUÉS de `sql/01_TallerMecanico_Schema.sql`, sobre la
   misma base (sqlcmd ... -d <base> -i sql/procedimientos/clientes.sql).
   No lleva `USE`: el nombre de la base lo elige quien lo ejecuta.

   Códigos de error de negocio que devuelve este archivo — el módulo
   estrena el rango 503xx, después de permisos (500xx), roles (501xx)
   y usuarios (502xx):
     50301  faltan campos obligatorios
     50302  ya existe un cliente con esa identificación
     50303  el cliente no existe
     50304  el tipo de cliente no es 'Fisico' ni 'Juridico'
     50305  el cliente tiene información asociada y no se puede eliminar

   Dos reglas que valen para todo el archivo:

   - **`TipoCliente` va sin tilde.** La tabla tiene
     `CK_Clientes_TipoCliente CHECK (TipoCliente IN ('Fisico','Juridico'))`,
     así que 'Físico' con tilde rompe el INSERT. La etiqueta acentuada
     es de la pantalla; lo que viaja a la base es el valor sin tilde, y
     el 50304 lo rechaza antes de que lo haga el CHECK con un error
     crudo.
   - **La identificación no es única en la base.** `Clientes` tiene un
     solo índice, el de la clave primaria. El criterio 3 de la #40 lo
     impone acá, y por eso el chequeo está en `sp_Clientes_Insertar`
     **y** en `sp_Clientes_Actualizar` (#41) excluyendo al propio
     cliente: validarlo sólo en el alta deja el agujero abierto por la
     edición, que es exactamente lo que le pasó al correo de usuarios
     en la #32. Comparación con `LOWER(...)`, como en usuarios y roles.
   ============================================================ */

/* ------------------------------------------------------------
   sp_Clientes_Insertar  (#40, criterio 6)
   Valida, inserta y devuelve la fila creada, para que el servicio
   responda el cliente sin una segunda lectura.

   `FechaRegistro` NO es parámetro: la pone el DEFAULT SYSDATETIME()
   de la tabla, como `Usuarios.FechaCreacion`. Mandarla desde la API
   es pedir el desfase de zona que costó la #31.

   Los tres campos opcionales (teléfono, correo, dirección) pasan a
   NULL cuando llegan vacíos —`NULLIF`—, igual que hace
   `sp_Usuarios_Insertar` con el correo: una cadena vacía en una
   columna que admite NULL es un dato falso.
   ------------------------------------------------------------ */
IF OBJECT_ID('dbo.sp_Clientes_Insertar', 'P') IS NOT NULL
    DROP PROCEDURE dbo.sp_Clientes_Insertar;
GO

CREATE PROCEDURE dbo.sp_Clientes_Insertar
    @TipoCliente    VARCHAR(10),
    @Identificacion VARCHAR(20),
    @Nombre         VARCHAR(150),
    @Telefono       VARCHAR(20)  = NULL,
    @Correo         VARCHAR(100) = NULL,
    @Direccion      VARCHAR(200) = NULL,
    @Estado         BIT          = 1
AS
BEGIN
    SET NOCOUNT ON;

    SET @TipoCliente    = LTRIM(RTRIM(ISNULL(@TipoCliente, '')));
    SET @Identificacion = LTRIM(RTRIM(ISNULL(@Identificacion, '')));
    SET @Nombre         = LTRIM(RTRIM(ISNULL(@Nombre, '')));
    SET @Telefono       = NULLIF(LTRIM(RTRIM(ISNULL(@Telefono, ''))), '');
    SET @Correo         = NULLIF(LTRIM(RTRIM(ISNULL(@Correo, ''))), '');
    SET @Direccion      = NULLIF(LTRIM(RTRIM(ISNULL(@Direccion, ''))), '');

    -- Criterio 2: tipo, identificación y nombre. Los otros tres son opcionales de verdad.
    IF @TipoCliente = '' OR @Identificacion = '' OR @Nombre = ''
    BEGIN
        THROW 50301, 'Debe completar los campos obligatorios.', 1;
    END

    IF @TipoCliente NOT IN ('Fisico', 'Juridico')
    BEGIN
        THROW 50304, 'El tipo de cliente debe ser Físico o Jurídico.', 1;
    END

    -- Criterio 3: la base no lo impide, lo impone este procedimiento.
    IF EXISTS (SELECT 1 FROM dbo.Clientes WHERE LOWER(Identificacion) = LOWER(@Identificacion))
    BEGIN
        THROW 50302, 'Ya existe un cliente con esa identificación.', 1;
    END

    INSERT INTO dbo.Clientes (TipoCliente, Identificacion, Nombre, Telefono, Correo, Direccion, Estado)
    VALUES (@TipoCliente, @Identificacion, @Nombre, @Telefono, @Correo, @Direccion, ISNULL(@Estado, 1));

    DECLARE @ClienteID INT = CAST(SCOPE_IDENTITY() AS INT);

    SELECT ClienteID, TipoCliente, Identificacion, Nombre, Telefono, Correo, Direccion, Estado, FechaRegistro
    FROM dbo.Clientes
    WHERE ClienteID = @ClienteID;
END;
GO
