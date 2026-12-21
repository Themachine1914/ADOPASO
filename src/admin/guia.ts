/**
 * Contenido de la Guía de uso del módulo de administración.
 * Describe solo lo que el software hace hoy; lo que falta va marcado como «Todavía no disponible».
 * Al agregar una función nueva, actualice aquí la categoría que corresponda.
 */

export interface Articulo {
  pregunta: string
  respuesta?: string
  pasos?: string[]
  nota?: string
  enlace?: { to: string; label: string }
  /** Función que todavía no existe en el software. */
  pendiente?: boolean
}

export interface CategoriaGuia {
  id: string
  titulo: string
  resumen: string
  soloAdmin?: boolean
  articulos: Articulo[]
}

export const GUIA: CategoriaGuia[] = [
  {
    id: 'entrar',
    titulo: 'Entrar al sistema',
    resumen: 'Iniciar sesión, tipos de usuario y qué hacer si no puede entrar.',
    articulos: [
      {
        pregunta: '¿Cómo entro al módulo de administración?',
        pasos: [
          'Abra la dirección del sitio y agregue /admin al final (por ejemplo: adopaso.vercel.app/admin).',
          'Escriba su correo y su contraseña.',
          'Pulse «Entrar». Verá la pantalla «Resumen».',
        ],
        nota: 'El módulo de administración no aparece en el menú público. Guarde la dirección en sus favoritos.',
      },
      {
        pregunta: 'Me dice «Su cuenta aún no está activa». ¿Qué hago?',
        respuesta:
          'Su usuario existe, pero un administrador todavía no lo ha activado. Pídale que entre a «Usuarios y roles» y marque su cuenta como activa. Después cierre sesión y vuelva a entrar.',
        enlace: { to: '/admin/guia#usuarios', label: 'Ver: cómo se activa un usuario' },
      },
      {
        pregunta: '¿Qué diferencia hay entre «Administrador» y «Consulta»?',
        respuesta:
          'Consulta puede ver caballos, descendencia, resultados, calendario y categorías de competencia. Administrador ve todo eso y además los datos personales (socios, criadores, montadores y jueces), puede registrar, corregir y eliminar, mantiene la directiva que se publica en «Nosotros», y usa el juzgamiento y la gestión de usuarios. El tipo de usuario aparece arriba a la derecha, debajo de su correo.',
      },
      {
        pregunta: 'Olvidé mi contraseña.',
        respuesta:
          'En la pantalla de entrada pulse «¿Olvidó su contraseña?», escriba su correo y pulse «Enviar enlace». Abra el enlace que le llega por correo (revise también spam); le lleva a una página donde pone su contraseña nueva dos veces y pulsa «Guardar contraseña». El enlace sirve una sola vez y vence en poco tiempo: si no funciona, pida otro. Si el correo no llega, avise al administrador.',
      },
      {
        pregunta: '¿Cómo salgo?',
        respuesta: 'Pulse «Salir», arriba a la derecha. Hágalo siempre si usa una computadora compartida.',
      },
    ],
  },
  {
    id: 'consultar',
    titulo: 'Buscar y consultar datos',
    resumen: 'Cómo buscar, filtrar por año, ver el detalle de un registro y pasar de página.',
    articulos: [
      {
        pregunta: '¿Qué muestra la pantalla «Resumen»?',
        respuesta:
          'Cuántos registros hay en cada sección (resultados, caballos, socios, etc.). Toque cualquiera para abrir esa sección.',
      },
      {
        pregunta: '¿Cómo busco algo?',
        pasos: [
          'Abra la sección en el menú de la izquierda (por ejemplo «Registro de caballos»).',
          'Escriba en el cuadro «Buscar…». La lista se actualiza sola mientras escribe.',
          'Puede buscar por nombre, código, padre, madre, expositor o criador, según la sección.',
        ],
        nota: 'No hace falta escribir el nombre completo ni respetar mayúsculas: «coronado» encuentra «MELVIN CORONADO».',
      },
      {
        pregunta: '¿Cómo veo solo un año?',
        respuesta:
          'En «Resultados» y «Calendario» hay un selector «Año» al lado del buscador. Elija el año; para ver todos, elija «Todos».',
      },
      {
        pregunta: '¿Cómo veo toda la información de un registro?',
        respuesta:
          'Toque la fila. Se abre la ventana «Detalle» con todos los campos, incluidos los que no caben en la tabla. Ciérrela con «Cerrar», tocando fuera de la ventana o con la tecla Esc.',
      },
      {
        pregunta: 'La lista se corta. ¿Dónde está el resto?',
        respuesta:
          'Cada página muestra 50 registros. Use «Anterior» y «Siguiente» al final de la tabla. Arriba se indica cuántos registros hay en total.',
      },
    ],
  },
  {
    id: 'competencias',
    titulo: 'Competencias y resultados',
    resumen: 'Resultados de cada caballo, calendario de competencias y categorías.',
    articulos: [
      {
        pregunta: '¿Qué hay en cada sección de «Competencias»?',
        respuesta:
          '«Resultados»: cada salida de un caballo en una competencia, con fecha, montador, categoría, puesto y puntos. «Calendario»: las fechas de cada competencia con su circuito y ciudad. «Categorías de competencia»: los tipos de clase (por ejemplo «Potrancas bellas formas de 36 a 60 meses») con sus rangos de edad y puntos.',
        enlace: { to: '/admin/participaciones', label: 'Abrir Resultados' },
      },
      {
        pregunta: '¿Cómo veo los ejemplares que compitieron en un evento y fecha?',
        pasos: [
          'Abra «Resultados».',
          'Elija el año en el selector «Año».',
          'Escriba el lugar en el buscador (por ejemplo «Ganadera»). Los resultados salen ordenados por fecha, del más reciente al más antiguo.',
        ],
        nota: 'En el sitio público, «Ranking → Por competencia» muestra lo mismo ordenado por puntos.',
      },
      {
        pregunta: '¿Hasta qué fecha están cargados los resultados?',
        respuesta:
          'Hasta la última competencia del archivo de Excel «competef» que se importó (hoy: 20 de junio de 2026). Para agregar competencias nuevas, vea «Actualizar datos desde Excel».',
        enlace: { to: '/admin/guia#actualizar', label: 'Ver: actualizar datos desde Excel' },
      },
      {
        pregunta: '¿Cómo registro los resultados de una competencia desde la pantalla?',
        respuesta:
          'Con «Competencias en vivo»: los jueces votan desde el celular y, cuando la mesa técnica cierra las categorías, la administración revisa los resultados y pulsa «Sincronizar con el ranking». Las competencias que no se hicieron en vivo siguen entrando con el Excel.',
        enlace: { to: '/admin/guia#competencias-en-vivo', label: 'Ver: Competencias en vivo' },
      },
      {
        pregunta: '¿Cómo agrego una fecha al calendario?',
        pasos: [
          'Abra «Calendario» y pulse «+ Registrar fecha del calendario».',
          'El código se sugiere solo. Escriba la «Fecha» (obligatoria) y, si dura varios días, la «Fecha de cierre».',
          'Escriba la «Competencia» (ej.: 4TA COMPETENCIA 2026), el «Circuito» y el «Lugar».',
          'Pulse «Registrar». La fecha aparece enseguida en el calendario del sitio público.',
        ],
        nota: 'Si deja vacío «Nombre visible», se escribe la fecha sola (ej.: 05 de Septiembre del 2026).',
        enlace: { to: '/admin/programa', label: 'Abrir Calendario' },
      },
      {
        pregunta: '¿Cómo cambio o elimino una fecha del calendario?',
        respuesta:
          'Toque la fecha en la lista. En la ventana «Detalle» pulse «Editar» para cambiarla o «Eliminar» para quitarla (pide confirmación y no se puede deshacer).',
      },
    ],
  },
  {
    id: 'caballos',
    titulo: 'Caballos y pedigrí',
    resumen: 'Registro genealógico, descendencia, ficha pública y certificado.',
    articulos: [
      {
        pregunta: '¿Cómo busco un caballo?',
        pasos: [
          'Abra «Registro de caballos».',
          'Escriba el nombre, el código (por ejemplo G-005282), el padre, la madre, el expositor o el criador.',
          'Toque la fila para ver todos sus datos: señas, ADN, microchip, abuelos y bisabuelos.',
        ],
        enlace: { to: '/admin/caballos', label: 'Abrir Registro de caballos' },
      },
      {
        pregunta: '¿Cómo veo los hijos de un padre o una madre?',
        respuesta:
          'Abra «Descendencia» y escriba el nombre o el código del padre o la madre. Verá sus hijos, nietos y bisnietos, con el parentesco de cada uno.',
        enlace: { to: '/admin/descendencia', label: 'Abrir Descendencia' },
      },
      {
        pregunta: '¿Dónde está el historial de competencias de un caballo y su certificado?',
        respuesta:
          'En su ficha pública. En el sitio, vaya a «Caballos», búsquelo y ábralo. La ficha muestra el certificado de registro, la genealogía y todas sus competencias con puesto y puntos.',
        enlace: { to: '/caballos', label: 'Abrir el directorio público de caballos' },
      },
      {
        pregunta: '¿Cómo registro un caballo nuevo (pedigrí)?',
        pasos: [
          'Abra «Registro de caballos» y pulse «+ Registrar caballo».',
          'El «Código de registro» se sugiere solo (el siguiente G-). Cámbielo si el caballo trae otro código (O- u otro).',
          'Escriba el «Nombre» y elija el «Sexo». Son obligatorios.',
          'Complete nacimiento, color, lugar y país. Elija la modalidad del libro (Paso Fino, Trocha, Trote y galope o Trocha y galope) y el tipo de registro genealógico (I, DO o G).',
          'En «Padre» y «Madre», busque por nombre o código y elija el caballo. Son obligatorios. Si no aparecen, pulse «Agregar nuevo» para la ficha completa, o «Agregar solo con nombre» si no tiene más datos: ese caballo queda como información incompleta y se usa en el árbol.',
          'En «Propietario» busque un socio, en «Criador» un criador y en «Asociación» la asociación. Si no existen, use «Agregar nuevo».',
          'Complete señas, ADN y microchip, y pulse «Registrar».',
        ],
        nota: 'Al guardar, el sistema arma los abuelos y bisabuelos a partir del registro de los padres, y agrega el caballo a la descendencia de cada antepasado. Si después completa los padres de una referencia, el árbol de sus hijos se actualiza solo. Al corregir un caballo antiguo, padre y madre no se exigen si el libro no trae su código.',
        enlace: { to: '/admin/caballos', label: 'Abrir Registro de caballos' },
      },
      {
        pregunta: '¿Cómo registro un padre o una madre si solo sé el nombre?',
        pasos: [
          'En el caballo nuevo, abra «Padre» o «Madre».',
          'Si no está en la lista, pulse «Agregar solo con nombre».',
          'Escriba el nombre y pulse «Registrar referencia». El sexo queda fijo (macho si es el padre, hembra si es la madre).',
          'Ese caballo recibe un código REF- y la clasificación «Información incompleta». Queda elegido como padre o madre.',
          'Termine el caballo nuevo y pulse «Registrar». El árbol muestra esos nombres.',
        ],
        nota: 'La referencia no sale en el directorio público ni se puede inscribir en una competencia. En «Registro de caballos», filtre por «Información incompleta» para completarla después. Cuando la pase a «Completa», sí aparece en el directorio. El código REF- no cambia.',
        enlace: { to: '/admin/caballos', label: 'Abrir Registro de caballos' },
      },
      {
        pregunta: '¿Cómo corrijo los datos de un caballo?',
        pasos: [
          'Busque el caballo en «Registro de caballos» y toque su fila.',
          'En «Detalle», pulse «Editar».',
          'Corrija lo necesario y pulse «Guardar cambios».',
        ],
        nota: 'El código de registro no se puede cambiar. Si corrige el padre, la madre, el sexo o el nombre, la genealogía y la descendencia se rehacen solas.',
      },
      {
        pregunta: '¿Cómo elimino un caballo registrado por error?',
        respuesta:
          'Toque su fila, pulse «Eliminar» y confirme. Solo se puede si el caballo no tiene resultados de competencia y no es padre, madre ni antepasado de otro caballo. Si murió, no lo elimine: edítelo y anote la «Fecha de muerte».',
      },
      {
        pregunta: '¿Cómo registro o corrijo una asociación?',
        pasos: [
          'Abra «Asociaciones» (en el grupo Personas).',
          'Pulse «+ Registrar asociación», escriba el nombre, la abreviatura y el país, y pulse «Registrar».',
          'Para corregir una, tóquela y pulse «Editar».',
        ],
        nota: 'Las asociaciones aparecen en el buscador «Asociación» al registrar un caballo. También puede crear una desde ahí, con «Agregar nuevo».',
        enlace: { to: '/admin/asociaciones', label: 'Abrir Asociaciones' },
      },
    ],
  },
  {
    id: 'personas',
    titulo: 'Socios, criadores, montadores y jueces',
    resumen: 'Datos de contacto de las personas de la asociación. Solo para administradores.',
    soloAdmin: true,
    articulos: [
      {
        pregunta: '¿Por qué un usuario de «Consulta» no ve estas secciones?',
        respuesta:
          'Tienen datos personales (teléfono, correo, dirección). Solo los administradores pueden verlos.',
      },
      {
        pregunta: '¿Cómo encuentro el teléfono o el correo de un socio?',
        pasos: [
          'Abra «Socios» (o «Criadores», «Montadores», «Jueces»).',
          'Escriba el nombre, el celular, el correo o parte de la dirección.',
          'Toque la fila para ver todos los datos de contacto.',
        ],
        enlace: { to: '/admin/socios', label: 'Abrir Socios' },
      },
      {
        pregunta: '¿Cuántos puntos lleva un criador, un expositor o un montador?',
        respuesta:
          'En el sitio público: «Ranking» → grupo «Personas», «Criadores», «Expositores», «Montadores» o «Jinetes y amazonas». En «Expositores» puede ver el general o una modalidad. Elija el año o una competencia. Toque un nombre para ver sus puntos competencia por competencia y año por año.',
        enlace: { to: '/ranking', label: 'Abrir el Ranking' },
      },
      {
        pregunta: '¿Cómo registro un jinete o una amazona?',
        pasos: [
          'Abra «Jinetes y amazonas» en el menú y pulse «+ Registrar jinete o amazona».',
          'Escriba el nombre, elija «Jinete» o «Amazona» y la fecha de nacimiento. Complete el contacto y pulse «Registrar».',
          'Esa misma persona aparece en «Montadores», con la clasificación Jinete o Amazona.',
        ],
        nota: 'Para corregir el nombre o el teléfono, pulse la fila en «Jinetes y amazonas» o en «Montadores» y luego «Editar». Es la misma ficha. Si en Montadores deja la clasificación en blanco, deja de salir en Jinetes y amazonas.',
        enlace: { to: '/admin/jinetes-amazonas', label: 'Abrir Jinetes y amazonas' },
      },
      {
        pregunta: '¿Cómo registro un socio, criador, montador o juez nuevo?',
        pasos: [
          'Abra la sección (por ejemplo «Socios») y pulse «+ Registrar socio».',
          'El «Código» se sugiere solo (el siguiente número). Escriba el «Nombre completo».',
          'Complete celular, correo, teléfonos y dirección, y pulse «Registrar».',
        ],
        nota: 'Al registrar un caballo, el propietario se elige entre los socios y el criador entre los criadores. Si no existen, se crean con «Agregar nuevo».',
      },
      {
        pregunta: '¿Cómo corrijo o elimino a una persona?',
        respuesta:
          'Toque su fila. En «Detalle», pulse «Editar» para corregir sus datos o «Eliminar» para borrarla (pide confirmación y no se puede deshacer). Eliminar a una persona no borra sus resultados ni los caballos que tenga.',
      },
      {
        pregunta: '¿Cómo sé qué socios están al día con la anualidad?',
        pendiente: true,
        respuesta:
          'Todavía no se puede. Los Excel no traen la fecha de pago ni el vencimiento de la membresía. Se agregará junto con el pago de la anualidad en línea y los recordatorios de vencimiento.',
      },
    ],
  },
  {
    id: 'competencias-en-vivo',
    titulo: 'Competencias en vivo',
    resumen:
      'Crear la competencia, inscribir caballos, numerarlos por edad y dar acceso a pre-pista, jueces y mesa técnica desde el celular.',
    soloAdmin: true,
    articulos: [
      {
        pregunta: '1. ¿Cómo creo una competencia?',
        pasos: [
          'Entre a «Competencias en vivo» en el menú.',
          'En «Tomar del calendario» elija el evento: se llenan solos el nombre, la fecha y el lugar. Si no está en el calendario, escríbalos a mano. El nombre y el lugar quedan en mayúsculas.',
          'Pulse «Crear competencia». Se abre la pantalla de la competencia.',
        ],
        nota: 'La fecha importa: la edad de cada caballo se cuenta a ese día para saber en qué categoría compite. Si hay un error de escritura en el nombre, la fecha o el lugar, pulse «Editar» en la pantalla de la competencia.',
        enlace: { to: '/admin/competencias', label: 'Abrir Competencias en vivo' },
      },
      {
        pregunta: '2. ¿Cómo inscribo un caballo cuando llaman?',
        pasos: [
          'En «Inscribir un caballo», escriba el nombre o el número de registro y elija el caballo de la lista.',
          'Se muestra cuántos meses tendrá el día de la competencia y solo las categorías de su modalidad. Si es Paso Fino, salen Paso fino, Performance, Placer y Bellas formas de su edad. En las demás modalidades sale una sola.',
          'Si es macho, además sale la clase de capones de esa modalidad: una sola, desde los 31 meses, para el castrado. Una hembra no la ve. Capones no reemplaza la clase de su edad: elíjala solo cuando el caballo es capón.',
          'La categoría marcada es la de la misma forma en que compitió la última vez, con la edad que tendrá ese día. Si hay que cambiarla, elija otra de la lista.',
          'El campo «Montador» trae a quien montó el caballo en esa última salida. Cámbielo si esta vez lo monta otra persona. Sin montador, esa persona no recibe sus puntos. Si ya monta otro caballo en la misma categoría, el sistema avisa antes de inscribir.',
          'Marque «Pagó la inscripción» si ya pagó.',
          'Pulse «Inscribir».',
          'Si hay que dejarlo en una categoría que no le corresponde, pulse «Inscribir en otra categoría», elíjala y confirme la pregunta.',
          'Si el caballo va a ratificación de fuera de concurso, pulse «Inscribir en esta clase» en ese recuadro. Puede estar también en la clase de su edad.',
        ],
        nota: 'Si el caballo no tiene fecha de nacimiento en el registro, no se puede inscribir: complétela primero en «Registro de caballos». Si se equivocó, pulse «Editar» en la lista de inscritos: cambia la categoría, el montador o el pago sin borrar la inscripción. La categoría solo se cambia hasta la pre-pista; después hay que volver a numerar. Si quita el único caballo de una categoría, la categoría se borra sola.',
      },
      {
        pregunta: '¿En qué orden salen las categorías a pista?',
        pasos: [
          'Bellas formas, Placer, Performance, Equitación (amazonas y jinetes), Diagonales (trote y galope, trocha y galope, trocha pura) y Paso fino.',
          'Dentro de cada modalidad van por edad, de la menor a la mayor, y la clase de capones cierra la modalidad (en Paso fino, después de la ratificación).',
          'Placer usa los mismos grupos de edad que Performance: potrancas y potros de 36 a 59 meses, y yeguas y caballos de 60 meses en adelante. Las categorías de Placer anteriores (31 a 35, 36 a 48, 49 a 60, 61 a 77, 78 a 100 y mayor de 101) quedan retiradas: se ven en «Categorías de competencia» sin la marca «En uso» y en los resultados viejos, pero ya no salen al inscribir.',
          'La ratificación de fuera de concurso va justo después de «Caballos paso fino mayor de 101 meses».',
          'Los gran campeonatos van al final.',
        ],
        nota: 'Es el orden de la lista de la competencia, de pre-pista, de la mesa técnica, de los jueces y de los resultados. Cada categoría guarda su lugar en la columna «Orden» de «Categorías de competencia». Las competencias finalizadas conservan el orden en que se juzgaron.',
      },
      {
        pregunta: '¿Cómo busco a un participante dentro de la competencia?',
        pasos: [
          'En la pantalla de la competencia, use «Buscar en esta competencia», arriba de la inscripción.',
          'Escriba el nombre del ejemplar, su número, su registro, o el nombre del jinete, la amazona, el montador, el propietario o el criador. No importan las tildes ni las mayúsculas.',
          'Cada resultado dice en qué categoría está, su número y su estado: en pista, pendiente, finalizada con su lugar, excusado o no asistió. Lo que coincide sale en dorado.',
          'Pulse «Ver en la categoría» para bajar a esa categoría en la lista.',
        ],
        nota: 'Mientras hay algo escrito, la búsqueda se actualiza sola cada 20 segundos. El lugar solo sale cuando la categoría ya está finalizada.',
      },
      {
        pregunta: '¿Cómo cierro la competencia al terminar el día si falta algo por revisar?',
        pasos: [
          'Al final de la pantalla de la competencia, pulse «Cerrar jornada y dejar en revisión» y confirme.',
          'Se saca todo de pista y los códigos de jueces y pre-pista dejan de entrar en sus tablets.',
          'Arriba sale el aviso «Jornada cerrada · en revisión» con las categorías que faltan por finalizar y los campeonatos con clasificados sin juzgar.',
          'Corrija con «Digitar resultados» o «Digitar de respaldo» desde su sesión de administrador; la mesa técnica también puede seguir con su código. Una categoría que no se juzgó se cierra como desierta o se elimina.',
          'Cuando todo esté finalizado, sincronice en «Resultados». Puede hacerlo días después.',
        ],
        nota: '«Volver a abrir» quita la revisión y los códigos vuelven a entrar. «Finalizar competencia» es distinto: apaga todos los códigos, también el de la mesa, y ya no se puede digitar. Al sincronizar, la competencia queda finalizada sola.',
      },
      {
        pregunta: '¿Cómo veo los ganadores y los puntos de la competencia?',
        pasos: [
          'En la pantalla de la competencia, baje a «Ganadores y puntos», debajo del buscador.',
          'Arriba sale cuántas categorías y campeonatos van finalizados y cuántos faltan.',
          '«Categorías» y «Campeonatos» muestran primero los que faltan, con su estado (en pista, pre-pista, inscripción abierta), y después los finalizados con sus lugares, el montador o participante y los puntos de cada lugar. El primer lugar desierto sale marcado.',
          '«Quién va sumando» ordena los ejemplares, los montadores y los jinetes y amazonas por los puntos que llevan en esta competencia.',
        ],
        nota: 'Se actualiza sola cada 30 segundos, o con «Actualizar». Los puntos se calculan con las reglas del ranking, pero solo entran al ranking cuando se sincroniza en «Resultados».',
      },
      {
        pregunta: '¿Cómo inscribo en ratificación de fuera de concurso?',
        pasos: [
          'En «Inscribir un caballo», elija el caballo como siempre.',
          'En el recuadro «Ratificación de fuera de concurso», pulse «Inscribir en esta clase».',
          'Si también compite, inscríbalo además en la categoría de su edad.',
        ],
        nota: 'Entran machos y hembras juntos, desde los 31 meses. La clase se numera y se juzga igual que las demás. No da puntos de ranking al caballo, al propietario, al criador ni al montador, y no entra al gran campeonato.',
      },
      {
        pregunta: '¿Cómo inscribo jinetes y amazonas?',
        pasos: [
          'Registre al niño o a la niña en «Jinetes y amazonas» del menú, si todavía no está.',
          'En la competencia, dentro de «Inscribir un caballo», pulse «Jinetes y amazonas».',
          'En «Niño o niña» búsquelo entre todos los montadores, o pulse «Agregar niño o niña» y escriba el nombre, si es jinete o amazona, y la fecha de nacimiento.',
          'Si la ficha que eligió no dice si es jinete o amazona, o no tiene fecha de nacimiento, pulse «Completar ficha», llene esos datos y guarde.',
          'La clase se marca sola con la edad que tendrá ese día. Puede cambiarla si hace falta. Elija el caballo.',
          'Marque «Pagó la inscripción» si ya pagó y pulse «Inscribir».',
        ],
        nota: 'La clase se numera, se juzga en vivo, a mano o digitando resultados, igual que las de caballos. Los puntos (1.º 25, 2.º 20, 3.º 15, 4.º 10 y 5.º 5) son solo del niño o de la niña. El caballo, el propietario y el criador quedan en cero, y la clase no entra al gran campeonato. Un mismo niño o niña no puede salir dos veces en la misma clase.',
      },
      {
        pregunta: '3. ¿Cómo cierro la inscripción y numero los caballos?',
        pasos: [
          'Cuando ya no se reciban más inscripciones, pulse «Cerrar inscripción y numerar».',
          'Cada categoría se numera sola: el caballo más adulto lleva el número 1 y el más joven el número más alto.',
          'Las categorías pasan a «Pre-pista».',
        ],
        nota: 'Si inscribe o cambia un caballo de categoría después de numerar, pulse «Volver a numerar». Solo cambian los números de las categorías que todavía no están en juzgamiento.',
      },
      {
        pregunta: '¿Cómo imprimo el formulario de dirección de eventos?',
        respuesta:
          'En la categoría, pulse «Imprimir formulario». Sale la hoja de esa clase, toda en mayúsculas: número, registro, asociación, nombre, sexo, nacimiento, padre, madre, abuelo materno, criador, propietario y montador, con el nombre y el lugar de la competencia. Si la votación final ya está capturada (la categoría cerrada, o cada juez con sus lugares completos), también sale el lugar de cada ejemplar que entró al recorrido. Va en blanco, sin fondo, para gastar poca tinta. En la ventana de impresión puede elegir «Guardar como PDF».',
      },
      {
        pregunta: '4. ¿Cómo doy acceso a pre-pista, jueces y mesa técnica?',
        pasos: [
          'En «Códigos de acceso», pulse «+ Mesa técnica» y «+ Pre-pista».',
          'Para cada juez, elíjalo en la lista y pulse «+ Juez 1», «+ Juez 2»… (hasta cinco).',
          'Cada puesto recibe un código de 8 letras. Pulse «Enviar por WhatsApp» para mandarle el enlace directo (usted elige el contacto), o «Copiar enlace» para pegarlo donde quiera.',
        ],
        nota: 'No necesitan usuario ni contraseña. Los códigos dejan de funcionar al pulsar «Finalizar competencia»; con «Cerrar jornada y dejar en revisión» solo sigue entrando el de la mesa técnica. Si quita el código de un juez, se borran también sus votos.',
      },
      {
        pregunta: '¿El enlace es por categoría o por persona?',
        respuesta:
          'Por persona (por puesto), no por categoría. Cada puesto recibe un solo enlace: uno para la pre-pista, uno para la mesa técnica y uno para cada juez. Con ese enlace la persona ve todas las categorías de la competencia y escoge la que está en pista en la lista «Categoría» de su pantalla.',
        pasos: [
          'Pre-pista: ve el número y el nombre de cada caballo y marca «Participante confirmado» o «No asistió».',
          'Mesa técnica: ve todo, desde la asistencia y los votos de cada juez hasta quién pasa, las excusas y la hoja de cómputo.',
          'Cada juez: ve solo números, nunca nombres, y solo su propia libreta.',
        ],
      },
      {
        pregunta: '¿Cómo es el enlace y cómo entra la persona?',
        pasos: [
          'El enlace lleva el código incluido, por ejemplo: adopaso.vercel.app/pista/K7M2QX9P. La persona solo lo abre en su celular o tableta y entra directo.',
          'Si no tiene el enlace a mano, puede abrir adopaso.vercel.app/pista y escribir su código de 8 letras.',
          'Arriba de su pantalla aparece su puesto, por ejemplo «Juez 2 · Juan Pérez». Así confirma que entró con el código correcto.',
        ],
        nota: 'El celular recuerda el código: si la persona cierra la página y vuelve a /pista, entra sola. Con «Salir» puede usar otro código.',
      },
      {
        pregunta: '¿Los códigos sirven para la próxima competencia?',
        respuesta:
          'No. Los códigos son de cada competencia. En la próxima se crean códigos nuevos y se envían otra vez. Los de una competencia finalizada ya no entran.',
      },
      {
        pregunta: '¿Qué hago si un enlace llega a quien no debe?',
        respuesta:
          'El enlace funciona como una llave: quien lo tenga entra a ese puesto. Envíelo solo a la persona de ese puesto. Si llegó a otra persona, pulse «Quitar» en ese código, cree uno nuevo para el mismo puesto y envíelo de nuevo. El código viejo deja de funcionar al instante.',
        nota: 'Si es el código de un juez, al quitarlo se borran también los votos que ya hizo. Hágalo antes de que empiece a votar, o pídale que vuelva a votar con el código nuevo.',
      },
      {
        pregunta: '¿Qué hace la pre-pista?',
        respuesta:
          'Ve la lista de la categoría que está en pista con el número y los mismos datos que la mesa técnica (nombre, sexo y edad, padre, madre, abuelo materno, criador, propietario y montador), y marca «Participante confirmado» o «No asistió». El que no asistió queda fuera: los jueces no lo pueden marcar ni votar. Con «Excusado» lo saca antes de entrar a pista: escribe el porqué y, si quiere, toma una foto o un video con la cámara o lo elige del celular o la tableta (hasta 6, máximo 50 MB cada uno, unos 30 segundos de video). Queda fuera igual que «No asistió», y la mesa técnica ve la nota y puede abrir las fotos y videos. Si se equivocó, pulse «Participante confirmado» y la excusa se borra. Para borrar una foto o un video ya guardado, ábralo con «Ver» y pulse «Borrar». Con «Cambiar montador» (o «Cambiar participante» en jinetes y amazonas) elige otro de la lista o corrige el nombre; cambia solo esa inscripción. Al terminar de revisar, pulse «Cerrar pre-pista»: los que no marcó quedan como «No asistió» y, si llega un ejemplar tarde, la pre-pista ya no lo puede confirmar. Solo la mesa técnica puede reabrirla con «Reabrir pre-pista». También pone los números con «Cambiar números».',
        nota: 'Si la mesa técnica está digitando la categoría, la pre-pista solo mira hasta que la mesa encienda el interruptor «Pre-pista» arriba en su pantalla. Con el interruptor encendido, la pre-pista confirma y pone números, y la mesa ve los cambios en unos segundos. La mesa lo puede apagar cuando quiera.',
      },
      {
        pregunta: '¿Qué hacen los jueces?',
        pasos: [
          'Formato A: tocan los números que quieren ver en el recorrido individual, hasta 6. Al terminar pulsan «Finalizar votación» y ya no pueden cambiarlo.',
          'Votación final: eligen el número para el 1.º, 2.º, 3.º, 4.º y 5.º lugar. Un número no se puede repetir. Al terminar pulsan «Finalizar votación».',
          'Excusar: en «Excusar un ejemplar» cada juez elige el motivo (acto de indocilidad, fuera de la modalidad, lo pidió el exhibidor o situación sanitaria). Queda excusado cuando lo vota la mayoría: 2 de 3 o 3 de 5.',
        ],
        nota: 'Los jueces solo ven números, nunca nombres ni propietarios, y cada uno ve solo su propia libreta. Solo pueden votar cuando la mesa técnica abre ese paso. Si la mesa abre dos grupos a la vez, arriba aparecen los dos: el juez y la pre-pista tocan el grupo que están mirando, y lo que marcan queda en ese grupo.',
      },
      {
        pregunta: '¿Qué hace la mesa técnica?',
        pasos: [
          'Elige la categoría que sale a pista con «Sacar a pista». Nadie la puede cambiar hasta que la mesa la finalice.',
          'Si suben dos grupos juntos, pulse «+ Abrir otro grupo en pista» y elija el segundo. Con «Abrir un evento completo» se abren de una vez todas las categorías numeradas de un evento (por ejemplo todas las Amazonas o todo Performance). No hay límite de grupos. Los gran campeonatos que ya tienen clasificados también salen en «+ Abrir otro grupo en pista» y se abren sin finalizar lo que está en pista. Un campeonato abierto sigue recibiendo solo el 1.º y el 2.º de las categorías que se cierren después; si ya había votos, la mesa ve un aviso para que los jueces los incluyan. Arriba aparecen los grupos: toque el que está trabajando para cambiar de uno a otro. Cada grupo guarda sus votos, sus números y su asistencia aparte, y cada uno se finaliza por separado.',
          'Arriba ve los pasos y en cuál va. El texto debajo dice qué falta para avanzar.',
          'Cambia números, confirma asistencia o marca «No asistió». Si enciende el interruptor «Pre-pista», la pre-pista también lo puede hacer desde su pantalla. En Formato A la asistencia queda al final de la pantalla y todavía se puede cambiar.',
          'En jinetes y amazonas se juzga al niño o la niña: en mesa técnica, pre-pista, acta y resultados sale primero el participante y después el caballo, y no dice «Montador».',
          'Cambia el paso de la categoría en orden: Pre-pista → Formato A → Recorrido individual → Votación final → Cerrada. Si elige un paso que todavía no se puede abrir, la pantalla dice qué falta.',
          'Anota el Formato A, las excusas y el 1.º al 5.º de cada juez, escribiendo el número. Finalice cada libreta.',
          'En la hoja de cómputo cada fila trae la ficha completa (sexo y edad, padre, madre, abuelo materno, criador, propietario y montador). En jinetes y amazonas sale primero el participante.',
          'En el formato A, con «Pasar a todos los que marcó algún juez» pasan los marcados (según el reglamento basta con un juez); también puede marcar «Pasa» uno por uno.',
          'Al terminar la votación final pulse «Finalizar categoría», luego «Imprimir acta (PDF)» para que firmen los jueces y la mesa técnica, y saque la siguiente categoría a pista.',
          'Si un juez no eligió algún lugar, se puede finalizar igual: donde no votó, el ejemplar cuenta 6, como en la suma a mano. La pantalla avisa a qué juez le faltó antes de finalizar.',
          'Si dos ejemplares quedan empatados (misma suma y los mismos lugares), no deja finalizar: es desempate en pista. Pulse «Reabrir» en cada juez, que voten de nuevo y finalice.',
        ],
      },
      {
        pregunta: '¿Cómo se captura una categoría con una sola persona?',
        respuesta:
          'La mesa técnica, con su código, hace todo: números, asistencia, formato A, quién pasa, excusas, votación y cierre. El administrador puede hacer lo mismo de respaldo con «Digitar de respaldo».',
        pasos: [
          'Si la categoría sigue en inscripción, pulse «Cerrar y numerar». El ejemplar más adulto lleva el 1.',
          'La mesa entra con su código, saca la categoría a pista y ve los pasos arriba.',
          'Cambia números si hace falta y confirma cada ejemplar, o márquelo «No asistió».',
          'Diga si lleva Formato A. Si lleva, anote hasta 6 números de cada juez, finalice cada libreta y marque quién pasa.',
          'En el recorrido anote la excusa de cada juez. Queda excusado con la mayoría: 2 de 3 o 3 de 5.',
          'En la votación final escriba el 1.º al 5.º de cada juez y finalice cada libreta.',
          'Pulse «Finalizar categoría», revise la hoja de cómputo y pulse «Imprimir acta (PDF)».',
        ],
        nota: 'Mientras la mesa digita, los jueces solo miran. La pre-pista también, salvo que la mesa encienda el interruptor «Pre-pista». El administrador usa el mismo camino desde «Digitar de respaldo». Si la categoría ya iba en vivo, la mesa o el administrador pueden tomarla y seguir digitando. «Cerrar y numerar» no elige el camino.',
      },
      {
        pregunta: '¿Cómo digito los resultados si la competencia ya pasó?',
        respuesta:
          'La inscripción es la misma. Después de cerrar y numerar la categoría, pulse «Digitar resultados». Una persona anota la votación final de cada juez y, si hace falta, la excusa de un caballo inscrito. No hay pre-pista ni Formato A en este camino.',
        pasos: [
          'Inscriba los caballos como siempre y pulse «Cerrar y numerar».',
          'Cree los códigos de la mesa técnica y de cada juez.',
          'En la categoría pulse «Digitar resultados» y luego «Empezar».',
          'Si un caballo quedó fuera, elija el motivo en «Excusar un inscrito».',
          'Anote el 1.º al 5.º de cada juez y pulse «Finalizar» en su libreta.',
          'Pulse «Cerrar categoría». El 1.º y el 2.º pasan solos al gran campeonato.',
          'Si todos los inscritos quedan excusados, pulse «Cerrar como desierta». No hay puestos y esa categoría no pasa al gran campeonato.',
          'Si los jueces no eligieron primero, pulse «Primer lugar desierto» antes de cerrar. El mejor de la hoja queda 2.º, el siguiente 3.º, y la categoría no pasa al gran campeonato.',
          'En Gran campeonato, «Anotar a mano» digita la votación de cada juez. Esa misma pantalla sirve durante la competencia y cuando ya pasó.',
        ],
        nota: 'Si la categoría ya se empezó en vivo o con el digitador y la pre-pista, «Digitar resultados» no se abre. En el gran campeonato no hay un tercer botón: no existe pre-pista, así que una sola persona digita en los dos momentos.',
      },
      {
        pregunta: '¿Cómo se juzga el gran campeonato?',
        respuesta:
          'El 1.º y el 2.º de cada grupo de 49 meses en adelante entran solos al cerrar su categoría. También entran performance, placer y bellas formas, con los grupos que ya tienen. Machos y hembras van en gran campeonatos distintos. No hay pre-pista ni Formato A: se va al recorrido individual y a la votación.',
        pasos: [
          'En el menú, debajo de «Competencias en vivo», abra «Gran campeonato». Ahí se ve quién ya clasificó y de qué categoría vino. La lista se actualiza sola al cerrar cada categoría.',
          'En vivo: la mesa técnica, en su pantalla, pulsa «Votar» cuando esa clase va a la pista. Los jueces eligen gran campeón, gran campeón reservado y primer a cuarto finalista. Quedan dos caballos sin premio.',
          'A mano: en «Gran campeonato» pulse «Anotar a mano» y luego «Empezar». Una sola persona anota la libreta de cada juez y el cierre. Esa misma pantalla sirve durante la competencia y cuando ya pasó.',
          'Gana la suma más baja. El 0 es el primer lugar y el 1 el segundo. Si solo hay dos ejemplares, se vota nada más el 0 y el 1. Si hay más, el siguiente lugar es 2, y así hasta el 5. Si un juez no contempló un lugar, marque «No contempló»: ese juez no suma y el caballo no lleva nada de esa libreta. Si el juez sí llenó todos los lugares con números, quien no fue votado cuenta un lugar peor que el último votado.',
          'Al sincronizar, esos premios valen 50, 45, 40, 35, 30 y 25 puntos, iguales para el caballo, el criador y el exhibidor. El gran campeón queda marcado como campeón.',
        ],
        nota: 'Si la mesa ya abrió el gran campeonato en vivo, no se puede capturar a mano, y al revés. Reabrir una categoría que ya alimentó el gran campeonato lo saca de la lista solo mientras ese gran campeonato no haya empezado. El tercer puesto de una categoría no clasifica. Los grupos de 48 meses o menos no entran.',
      },
      {
        pregunta: '¿Cada cuánto se actualizan las pantallas?',
        respuesta:
          'Cada 4 segundos, solas. Lo que marca la pre-pista o vota un juez aparece en la mesa técnica en ese tiempo, sin recargar la página.',
      },
      {
        pregunta: '5. ¿Cómo paso los resultados al ranking?',
        pasos: [
          'Cuando la mesa técnica cierre todas las categorías, abra la competencia y baje a «Resultados».',
          'Revise cada categoría: puesto, número, caballo, propietario, criador, montador y puntos (1.º 25, 2.º 20, 3.º 15, 4.º 10 y 5.º 5). Lea los avisos: categorías sin cerrar, categorías sin ganador o premiados sin montador.',
          'Si todo está bien, pulse «Sincronizar con el ranking» y confirme.',
          'Los resultados pasan a «Resultados» y al ranking público: caballos, expositores, criadores y montadores. En jinetes y amazonas, los puntos van solo a esa persona, en su clase. En ratificación de fuera de concurso todos quedan en cero. La competencia queda finalizada.',
        ],
        nota: 'Entran todos los que asistieron; los que no asistieron no cuentan. Si encuentra un error después, pulse «Deshacer sincronización», corrija y vuelva a sincronizar. Una competencia sincronizada no se puede eliminar, y una simulación nunca se sincroniza.',
      },
    ],
  },
  {
    id: 'simulacion',
    titulo: 'Simulación de prueba',
    resumen: 'Ensayar una competencia completa para probar los pasos y los accesos, o para mostrársela a un cliente.',
    soloAdmin: true,
    articulos: [
      {
        pregunta: '¿Para qué sirve la simulación?',
        respuesta:
          'Es una competencia de práctica con fecha de hoy. Sirve para enseñarle al cliente lo que ve cada puesto (mesa técnica, pre-pista y jueces) y para comprobar que cada paso y cada acceso funcionan antes de una competencia real. No es oficial, no cuenta para el ranking y se puede borrar.',
      },
      {
        pregunta: '1. ¿Cómo creo una simulación?',
        pasos: [
          'Entre a «Competencias en vivo» en el menú.',
          'Pulse «Crear simulación de prueba», arriba a la derecha.',
          'Espere unos segundos: se inscriben caballos reales del registro en tres categorías y se crean los códigos de mesa técnica, pre-pista y tres jueces de prueba.',
          'Se abre solo el «Ensayo de competencia».',
        ],
        nota: 'En la lista de competencias, las simulaciones dicen «Simulación». En las pantallas de pista aparece el aviso «SIMULACIÓN · no es oficial».',
        enlace: { to: '/admin/competencias', label: 'Abrir Competencias en vivo' },
      },
      {
        pregunta: '2. ¿Cómo le enseño al cliente lo que ve cada puesto?',
        pasos: [
          'En «Códigos de prueba», pulse «Ver todas las pantallas lado a lado». Aparecen las cinco pantallas una al lado de la otra, del tamaño de un celular.',
          'O pulse «Abrir en otra pestaña» en cada código para verlas por separado.',
          'Para que sea más real, dele al cliente un código de juez: que lo abra en su celular y vote él mismo.',
        ],
      },
      {
        pregunta: '3. ¿Cómo avanzo los pasos?',
        pasos: [
          'En «Pasos», pulse «Ejecutar» en cada paso, en orden: numerar, sacar la categoría a pista, pre-pista, formato A, la mesa escoge, votación y finalizar. Del segundo al último se repiten con cada categoría. El sistema hace lo que haría cada puesto con su código.',
          'Después de cada paso, mire cómo cambian las pantallas.',
          'Si prefiere hacerlo a mano, use los celulares con los códigos: el ensayo también lo registra.',
          'Para verlo todo de una vez, pulse «Simular la competencia completa».',
        ],
      },
      {
        pregunta: '4. ¿Cómo sé que todo salió bien?',
        respuesta:
          '«Revisión de los pasos» marca cada paso con ✓ (bien), ✗ (algo está mal) o … (falta hacerlo). Revisa que cada caballo esté en su categoría, que la numeración vaya del más adulto al más joven, que nadie ausente o excusado pase al recorrido, que los votos sean válidos y que salga el ganador de cada categoría. Se actualiza sola cada 5 segundos.',
        nota: 'Si aparece una ✗, tome una captura y envíela a soporte.',
      },
      {
        pregunta: '5. ¿Cómo pruebo los accesos?',
        respuesta:
          'Pulse «Probar accesos». El sistema intenta entrar con un código inventado y que cada puesto haga lo que no le toca: que un juez vea nombres o votos de otro, que un juez escoja o cambie el paso, que la pre-pista vote. Todo debe salir con ✓, es decir, rechazado.',
      },
      {
        pregunta: '¿Cómo le enseño al cliente el paso al ranking?',
        respuesta:
          'Después de ejecutar todos los pasos, pulse «Ver la competencia» y baje a «Resultados». Ahí está la revisión con el puesto, los puntos y el montador de cada premiado, igual que en una competencia real. El botón «Sincronizar con el ranking» queda apagado porque es una simulación: el ranking oficial no se toca.',
      },
      {
        pregunta: '6. ¿Cómo borro la simulación?',
        pasos: ['Al final del ensayo, pulse «Borrar simulación».', 'Se eliminan sus inscripciones, votos y códigos. Los caballos del registro no se tocan.'],
      },
    ],
  },
  {
    id: 'juzgamiento',
    titulo: 'Juzgamiento en vivo',
    resumen: 'Abrir una clase, anotar ejemplares y jueces, votar en la libreta F-2 y sacar la hoja de cómputo.',
    soloAdmin: true,
    articulos: [
      {
        pregunta: '1. ¿Cómo abro una clase?',
        pasos: [
          'Entre a «Juzgamiento» en el menú.',
          'En «Tomar del calendario» elija la competencia: se llenan solos el evento, la fecha y el lugar. Si no está en el calendario, escríbalos a mano.',
          'Escriba la «Categoría» (por ejemplo «Potros trocha pura 31 a 35 meses») y, si lo tiene, el «Código de la clase».',
          'Pulse «Abrir clase». Se abre el formulario de esa clase.',
        ],
        enlace: { to: '/admin/juzgamiento', label: 'Abrir Juzgamiento' },
      },
      {
        pregunta: '2. ¿Cómo agrego los ejemplares de la clase?',
        pasos: [
          'En «Formulario dirección de eventos», el número del ejemplar se sugiere solo (1, 2, 3…). Cámbielo si hace falta.',
          'Escriba el número de «Registro» del caballo y pulse «Traer del registro»: se llenan nombre, sexo, nacimiento, padre, madre, criador y propietario.',
          'Complete el «Montador».',
          'Pulse «Agregar ejemplar». Repita para cada caballo.',
        ],
        nota: 'Si sale «Ese registro no está en el libro», revise el código o escriba los datos a mano. Para quitar un ejemplar, use «Quitar» en su fila.',
      },
      {
        pregunta: '3. ¿Cómo asigno los jueces?',
        pasos: [
          'En «Jueces de la clase», elija el juez en la lista y pulse «Asignar».',
          'Repita hasta cinco jueces. El orden (Juez 1, Juez 2…) es el de la hoja de cómputo.',
        ],
        nota: 'Los jueces salen del registro de jueces. Si falta uno, regístrelo primero en «Jueces» con «+ Registrar juez».',
      },
      {
        pregunta: '4. ¿Cómo marco los que pasan a votación (formato A)?',
        respuesta:
          'En la «Libreta de juzgamiento – formato A», deje marcados los ejemplares escogidos para competir y desmarque los que no pasan. Debajo se muestra la lista de los que pasan a votación.',
      },
      {
        pregunta: '5. ¿Cómo anoto la votación de cada juez (libreta F-2)?',
        pasos: [
          'Cada juez tiene su propia libreta F-2.',
          'En cada casilla (GC, GCR, MJ, 1, 2, 3, 4, 5) escriba el número del ejemplar que el juez puso en ese lugar.',
          'Salga de la casilla (toque fuera o pulse Tab) para guardar.',
        ],
        nota: 'El sistema no deja poner un número que no esté entre los escogidos, ni poner el mismo ejemplar en dos puestos (1 a 5) de la misma libreta.',
      },
      {
        pregunta: '6. ¿Cómo se calcula el resultado (hoja de cómputo)?',
        respuesta:
          'La «Hoja de cómputo» suma el lugar que le dio cada juez a cada ejemplar. La suma más baja queda primera. Si dos empatan en la suma, gana el que la mayoría de los jueces puso más arriba (por ejemplo 3-2-2 le gana a 1-3-3, porque dos jueces lo pusieron por encima). Si sigue el empate, más primeros lugares, luego más segundos, y así. Un ejemplar recibe puesto solo cuando todos los jueces lo votaron.',
      },
      {
        pregunta: '¿Qué hago si los jueces no eligieron primer lugar?',
        respuesta:
          'En la votación final, la mesa técnica pulsa «Primer lugar desierto» antes de «Finalizar categoría». Anote los lugares que dio cada juez como siempre: el mejor de la hoja queda 2.º, el siguiente 3.º, y así. Los puntos son los de ese puesto y nadie de esa categoría pasa al gran campeonato. Se quita con «Quitar primer lugar desierto» mientras la categoría no esté finalizada; si ya se finalizó, reábrala.',
      },
      {
        pregunta: '¿Cómo elimino una clase?',
        respuesta:
          'Dentro de la clase, pulse «Eliminar clase» (debajo del título) y confirme. Se borran la clase, sus ejemplares y sus votaciones. No se puede deshacer.',
      },
      {
        pregunta: '¿El resultado del juzgamiento pasa al ranking?',
        respuesta:
          'Las clases que se abren aquí, sueltas, no. Las que forman parte de una competencia de «Competencias en vivo» sí: se revisan y se sincronizan desde la pantalla de la competencia.',
        enlace: { to: '/admin/guia#competencias-en-vivo', label: 'Ver: Competencias en vivo' },
      },
    ],
  },
  {
    id: 'usuarios',
    titulo: 'Usuarios y roles',
    resumen: 'Dar acceso a una persona, activarla y elegir qué puede ver. Solo para administradores.',
    soloAdmin: true,
    articulos: [
      {
        pregunta: '¿Cómo le doy acceso a una persona nueva?',
        pasos: [
          'El registro abierto está desactivado, así que la cuenta se crea en Supabase: Authentication → Users → «Add user». Escriba su correo y una contraseña temporal.',
          'Entre a «Usuarios y roles» aquí. La persona aparece como «Consulta» y sin activar.',
          'Marque la casilla «Activo».',
          'Si debe ver datos personales o usar el juzgamiento, cambie el rol a «Administrador».',
          'Pásele la dirección /admin y su contraseña temporal.',
        ],
        enlace: { to: '/admin/usuarios', label: 'Abrir Usuarios y roles' },
      },
      {
        pregunta: '¿Cómo le quito el acceso a alguien?',
        respuesta:
          'En «Usuarios y roles», desmarque «Activo». La persona ya no verá nada, aunque sepa su contraseña.',
      },
      {
        pregunta: '¿Por qué no puedo cambiar mi propio usuario?',
        respuesta:
          'Para que nadie se quite el acceso por error. Otro administrador tiene que hacer el cambio.',
      },
    ],
  },
  {
    id: 'directiva',
    titulo: 'Directiva',
    resumen: 'Los nombres que el público ve en «Nosotros»: mesa directiva y vocales.',
    soloAdmin: true,
    articulos: [
      {
        pregunta: '¿Dónde ve el público a la directiva?',
        respuesta:
          'En «Nosotros», en el menú del sitio. Ahí aparecen el presidente, el vicepresidente, el secretario, el tesorero y los vocales que estén marcados como visibles.',
        enlace: { to: '/nosotros', label: 'Abrir Nosotros' },
      },
      {
        pregunta: '¿Cómo cambio a un miembro de la directiva?',
        pasos: [
          'Abra «Directiva» en el menú de administración.',
          'Corrija el nombre en la fila. El cambio se guarda al salir del campo.',
          'Para cambiar el puesto, elija otro cargo en la lista.',
          'Para que deje de verse en el sitio sin borrarlo, desmarque «Visible».',
          'Para quitarlo del todo, pulse «Eliminar».',
        ],
        nota: 'Solo puede haber una persona visible en cada cargo de la mesa. Si el puesto ya está ocupado, desactive al actual o cámbiele el cargo antes de asignar a otra persona.',
        enlace: { to: '/admin/directiva', label: 'Abrir Directiva' },
      },
      {
        pregunta: '¿Cómo agrego un vocal y cómo lo ordeno?',
        pasos: [
          'Escriba el nombre, elija «Vocal» y pulse «Agregar».',
          'Use las flechas de esa fila para subirlo o bajarlo. Ese es el orden de «Nosotros».',
        ],
      },
    ],
  },
  {
    id: 'sitio',
    titulo: 'El sitio público',
    resumen: 'Qué ve el público: ranking, caballos, competencias, la directiva y reportes de puntos.',
    articulos: [
      {
        pregunta: '¿Qué reportes de puntos tiene el ranking?',
        respuesta:
          '«Caballos»: «Ranking» (modalidad, edad y sexo: Paso fino, Performance, Placer, Trocha pura, Trocha y galope, Trote y galope o Bellas formas; en proceso de 31 a 35 meses, joven de 36 a 48, o general de 49 en adelante; machos y hembras por separado), «Por categoría», «Por competencia» y «Reproductor del año». En reproductores, cada padre suma los puntos que sacaron sus hijos en el año. Toque un nombre para ver esos hijos. «Personas»: «Montadores», «Jinetes y amazonas» (por clase), «Criadores» y «Expositores» (general, con todas las modalidades, o una sola: Paso fino, Performance, Placer, Trocha pura, Trocha y galope, Trote y galope o Bellas formas).',
        enlace: { to: '/ranking', label: 'Abrir el Ranking' },
      },
      {
        pregunta: '¿Cómo veo el ranking de reproductor del año?',
        pasos: [
          'En «Ranking», elija el año y la pestaña «Reproductor del año».',
          'La lista ordena a los padres por los puntos que sumaron sus hijos.',
          'Toque un reproductor para ver qué hijos aportaron esos puntos.',
        ],
        enlace: { to: '/ranking?vista=reproductor', label: 'Abrir reproductores' },
      },
      {
        pregunta: '¿Cómo saco el reporte de puntos de un montador por competencia y por año?',
        pasos: [
          'En «Ranking», elija el año y la pestaña «Montadores».',
          'En «Competencia» deje «Todo el año» o elija una competencia.',
          'Toque el nombre del montador. Su página muestra los puntos de cada competencia del año y un resumen año por año.',
        ],
      },
      {
        pregunta: '¿Cómo saco la puntuación de jinetes y amazonas por categoría?',
        pasos: [
          'En «Ranking», pestaña «Jinetes y amazonas».',
          'Elija la «Clase» (por ejemplo «Amazonas Junior de 12 a 14 años»).',
          'Opcional: elija una competencia en lugar de «Todo el año».',
        ],
      },
      {
        pregunta: 'Un nombre sale dos veces en el ranking.',
        respuesta:
          'Los puntos se agrupan por nombre, porque los códigos del Excel no son confiables. Si una persona está escrita de dos formas (por ejemplo con y sin segundo apellido), sale dos veces. Hay que corregir el nombre en el Excel y volver a importar.',
      },
    ],
  },
  {
    id: 'actualizar',
    titulo: 'Actualizar datos desde Excel',
    resumen: 'Cómo cargar las competencias nuevas. Lo hace la persona encargada del sistema.',
    soloAdmin: true,
    articulos: [
      {
        pregunta: '¿De dónde salen los datos?',
        respuesta:
          'De los Excel de la carpeta «Todas las estadísticas»: competef (resultados), pedegree (caballos), padres (descendencia), programa (calendario), eventos (categorías), socios, criador, montar y jueces.',
        nota: 'Use siempre «competef.xlsx» para los resultados. El archivo viejo «compete.xls» se corta en 16,383 filas (marzo de 2016).',
      },
      {
        pregunta: '¿Cómo agrego las competencias nuevas?',
        pasos: [
          'Reemplace «competef.xlsx» en la carpeta «Todas las estadísticas» por la versión nueva exportada.',
          'En la computadora del proyecto, revise primero sin cargar nada: python3 scripts/importar_estadisticas.py --verificar',
          'Si el informe no muestra «PROBLEMAS», cargue solo lo nuevo: SUPABASE_DB_URL=\'…\' python3 scripts/importar_estadisticas.py --agregar',
          'Al final muestra cuántas filas se agregaron y la fecha de la última competencia.',
        ],
        nota: '«--agregar» solo inserta resultados cuyo número todavía no está en la base: no borra ni cambia nada. No use «--reemplazar»: borra todas las tablas y las vuelve a cargar.',
      },
      {
        pregunta: '¿Dónde está la contraseña de la base de datos?',
        respuesta:
          'En Supabase → botón «Connect» → Session pooler. La contraseña es la de la base de datos, no la de la cuenta. Nunca la escriba en el código ni la comparta por chat.',
      },
    ],
  },
  {
    id: 'pendiente',
    titulo: 'Lo que todavía no se puede hacer',
    resumen: 'Funciones pedidas por ADOPASO que aún no están en el software.',
    articulos: [
      {
        pregunta: 'Saber qué socios están al día y cuáles no',
        pendiente: true,
      },
      {
        pregunta: 'Pagar la anualidad en línea y enviar recordatorios de vencimiento',
        pendiente: true,
      },
      {
        pregunta: 'Registrar a mano resultados de una competencia que no se hizo en vivo (sin Excel)',
        pendiente: true,
      },
    ],
  },
]

export function textoArticulo(a: Articulo): string {
  return [a.pregunta, a.respuesta, a.nota, ...(a.pasos ?? [])].filter(Boolean).join(' ')
}
