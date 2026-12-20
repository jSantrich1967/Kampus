type Option = { text: string; feedback: string };
export type Scene = {
  context: string;
  question: string;
  choices: [Option, Option, Option];
  best: 0 | 1 | 2;
};

export const LABS = [
  { id: "diccion", name: "Dicción y expresión oral", task: "Grábate y practica claridad, pausas y tono de voz.", minutes: 5 },
  { id: "redaccion", name: "Redacción", task: "Escribe un correo, revísalo con una guía y mejora tu segunda versión.", minutes: 6 },
  { id: "lectura", name: "Comprensión lectora", task: "Lee un aviso y encuentra la evidencia que sostiene tu respuesta.", minutes: 4 },
  { id: "negociacion", name: "Negociación", task: "Descubre qué necesita la otra parte y plantea un acuerdo concreto.", minutes: 5 },
  { id: "ventas", name: "Ventas y escucha activa", task: "Haz preguntas antes de recomendar y responde a una objeción sin presionar.", minutes: 5 },
  { id: "presentacion", name: "Preséntate y vende una idea", task: "Ensaya una entrevista o una propuesta breve con evidencia y un próximo paso.", minutes: 6 },
] as const;

export type LabId = typeof LABS[number]["id"];
export type ScenarioId = "lectura" | "negociacion" | "ventas";
export const isLabId = (value: unknown): value is LabId => LABS.some(lab => lab.id === value);

export const SCENARIOS: Record<ScenarioId, readonly [Scene, Scene]> = {
  lectura: [
    {
      context: "Aviso: «El laboratorio cerrará el lunes para mantenimiento. Las prácticas de ese día pasan al miércoles en el mismo horario. Los grupos del martes conservan su horario».",
      question: "¿Qué cambia para el grupo que practica los martes?",
      choices: [
        { text: "También pasa al miércoles.", feedback: "El aviso mueve solo las prácticas del lunes. Busca la frase sobre el martes." },
        { text: "No cambia; el aviso dice que conserva su horario.", feedback: "Correcto. Citaste la frase que respalda la respuesta, sin extender el cambio a otro grupo." },
        { text: "Se cancela toda la semana.", feedback: "El cierre es el lunes. El texto no anuncia un cierre de toda la semana." },
      ],
      best: 1,
    },
    {
      context: "Nota: «El club prestará calculadoras a quienes las soliciten antes del jueves. La entrega será el viernes. Habrá 12 unidades disponibles».",
      question: "¿Qué puede afirmarse sin suponer información adicional?",
      choices: [
        { text: "Todos los que las pidan recibirán una.", feedback: "El texto fija 12 unidades, pero no dice cuántas se solicitarán." },
        { text: "El viernes todavía se podrán solicitar.", feedback: "El viernes es la entrega, no el plazo para solicitar." },
        { text: "La solicitud debe hacerse antes del jueves.", feedback: "Correcto. Separa el plazo escrito de lo que el aviso no garantiza." },
      ],
      best: 2,
    },
  ],
  negociacion: [
    {
      context: "Necesitas 40 carpetas a más tardar el viernes. El proveedor dice que no puede bajar el precio por 40 entregadas juntas, pero aún no sabes qué limita su oferta.",
      question: "¿Qué respuesta abre mejor la negociación?",
      choices: [
        { text: "¿Qué pesa más en el costo: la cantidad, el plazo o el envío?", feedback: "Bien. Preguntas por las restricciones antes de ceder o exigir." },
        { text: "Primero dime cuánto es lo menos y no hablemos de nada más.", feedback: "Centrarte solo en el precio cierra opciones como retirar tú el pedido." },
        { text: "Acepto el precio sin revisar otras condiciones.", feedback: "Puedes aceptar después de verificar si existe una alternativa útil para ambos." },
      ],
      best: 0,
    },
    {
      context: "Otro proveedor tiene 20 carpetas para el viernes y el resto el lunes. Para tu actividad solo hacen falta 20 el viernes; las demás pueden esperar.",
      question: "¿Qué acuerdo propones?",
      choices: [
        { text: "Que mande las 40 cuando pueda, sin fechas.", feedback: "Falta asegurar la disponibilidad de las primeras 20." },
        { text: "20 el viernes y 20 el lunes, con precio total y horarios confirmados.", feedback: "Bien. Conservas lo que de verdad necesitas y dejas condiciones verificables." },
        { text: "Exigir las 40 el viernes sin explicar por qué.", feedback: "Esa exigencia no responde a tu necesidad real y puede hacer inviable el acuerdo." },
      ],
      best: 1,
    },
  ],
  ventas: [
    {
      context: "Una clienta busca una lámpara para estudiar cuando se va la luz. Hay una pequeña y otra de mayor autonomía. Todavía no sabes cuánto tiempo la necesita.",
      question: "¿Qué le dices primero?",
      choices: [
        { text: "Compra la más cara, que siempre es la mejor.", feedback: "El precio no sustituye entender el uso de la clienta." },
        { text: "¿Cuántas horas necesitas de luz y cuál es tu presupuesto?", feedback: "Bien. Preguntas lo necesario para recomendar, sin presionar." },
        { text: "La económica sirve para todo, llévatela ya.", feedback: "No prometas autonomía o cobertura que no has comprobado." },
      ],
      best: 1,
    },
    {
      context: "Otro cliente necesita al menos tres horas de luz. La lámpara económica dura dos según su ficha. La otra dura cuatro en el modo que él usaría, pero cuesta más de lo que tenía previsto.",
      question: "¿Cómo respondes a la objeción de precio?",
      choices: [
        { text: "Asegurarle que la económica también le durará tres horas.", feedback: "No hay base para esa garantía; podrías venderle algo que no le sirve." },
        { text: "Decirle que, si no compra ya, va a perder su oportunidad.", feedback: "La presión no resuelve su presupuesto ni su necesidad." },
        { text: "Explicar la diferencia de autonomía y ofrecer buscar otra opción de tres horas dentro del presupuesto.", feedback: "Bien. Eres honesto sobre el límite y buscas otra opción antes de presionar." },
      ],
      best: 2,
    },
  ],
};
