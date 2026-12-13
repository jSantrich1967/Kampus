export const TRUST_ITEMS = [
  { label: "Sin tarjeta", sub: "La cuenta gratis no pide pago" },
  { label: "En tu navegador", sub: "Sin instalar nada, en tu teléfono o PC" },
  { label: "Sin renovación automática", sub: "El acceso dura hasta la fecha que pagaste" },
] as const;

export const TESTIMONIALS = [
  {
    quote:
      "Pasé de estudiar 3 horas sin rumbo a sesiones de 45 minutos con plan. La misión diaria me dice exactamente por dónde empezar y aprobé Cálculo con 17.",
    name: "María F.",
    role: "Estudiante universitaria · Lima",
    rating: 5,
  },
  {
    quote:
      "Genero el examen de práctica en minutos y veo quién va quedando atrás antes del parcial. Me ahorra las noches armando pruebas en Word.",
    name: "Carlos R.",
    role: "Docente de Matemáticas · Colegio San Ignacio",
    rating: 5,
  },
  {
    quote:
      "El reporte para la familia nos quitó las discusiones de '¿estudiaste?'. Ahora vemos el progreso real cada semana, sin tener que preguntar.",
    name: "Ana B.",
    role: "Madre de dos estudiantes · Bogotá",
    rating: 5,
  },
] as const;

export const PRICING_PLANS = [
  {
    name: "Estudiante",
    price: "Gratis",
    period: "para siempre",
    description: "Todo lo que necesitas para estudiar con plan, sin pagar nada.",
    features: [
      "Tu misión diaria de estudio",
      "Plan adaptativo según tus exámenes",
      "Tarjetas y resúmenes con IA (uso diario limitado)",
      "Demo sin cuenta: prueba limitada del Tutor IA y del Modo examen",
      "Seguimiento de tu progreso",
    ],
    highlighted: false,
  },
  {
    name: "Pro",
    price: "$5",
    period: "/ mes",
    usdPrice: 5,
    description: "Pagas por Pago Móvil o Zelle y te activamos el mismo día. Sin renovación automática.",
    features: [
      "Todo lo del plan Estudiante",
      "Uso del Tutor IA, Modo examen y Modo aprobar con los límites del plan",
      "Avisos por WhatsApp de exámenes, clases y duelos",
      "Sin tarjeta: pagas en bolívares a la tasa BCV o por Zelle",
    ],
    highlighted: true,
  },
  {
    name: "Institución",
    price: "A medida",
    period: "",
    description: "Licencias para facultades, academias y centros formativos.",
    features: [
      "Panel docente",
      "Enlaces a Moodle o Canvas (no sincroniza cursos ni notas)",
      "Inicio con Google si el colegio lo activa; no es un SSO federado",
      "Formación del equipo",
    ],
    highlighted: false,
  },
] as const;

export const LANDING_SECTIONS = [
  { id: "nav", label: "Navegación", file: "kampus-lumina-nav.tsx" },
  { id: "hero", label: "Héroe / Inicio", file: "sections/hero-section.tsx" },
  { id: "como-funciona", label: "Cómo funciona", file: "sections/how-it-works-section.tsx" },
  { id: "funciones", label: "Funciones", file: "sections/features-section.tsx" },
  { id: "testimonios", label: "Testimonios", file: "sections/testimonials-section.tsx" },
  { id: "precios", label: "Precios", file: "sections/pricing-section.tsx" },
  { id: "faq", label: "Preguntas frecuentes", file: "sections/faq-section.tsx" },
  { id: "cta-final", label: "CTA final", file: "sections/final-cta-section.tsx" },
  { id: "contacto", label: "Contacto", file: "kampus-contact-footer.tsx" },
  { id: "register", label: "Registro", file: "auth/email-auth-panel.tsx", href: "/register" },
  { id: "login", label: "Login", file: "auth/email-auth-panel.tsx", href: "/login" },
] as const;

export const FAQS = [
  {
    question: "¿Kampus es gratis?",
    answer:
      "Sí, el plan Estudiante es gratis y no pide tarjeta. También puedes probar el Tutor IA y el Modo examen en la demo sin cuenta. Para el uso continuo y Modo aprobar, activa Pro por 5 USD al mes.",
  },
  {
    question: "¿Cómo se calcula el precio en bolívares?",
    answer:
      "El número en bolívares multiplica 5 USD por la tasa oficial del BCV del día. Pagas ese monto por Pago Móvil, reportas tu referencia en la app y activamos tu Pro el mismo día.",
  },
  {
    question: "¿Puedo usar Kampus en mi colegio o universidad?",
    answer:
      "Sí. El plan Institución incluye panel docente y formación del equipo. Hoy puedes guardar un enlace de regreso a Moodle o Canvas; no sincroniza cursos, listas ni notas. El inicio con Google es opcional y no reemplaza el directorio del colegio. Escríbenos y acordamos por escrito qué incluye la propuesta.",
  },
  {
    question: "¿Necesito instalar algo?",
    answer:
      "No. Kampus funciona directamente en tu navegador, en computadora o teléfono. Si quieres, puedes instalarla como aplicación desde el navegador para acceder más rápido.",
  },
  {
    question: "¿Kampus reemplaza a mis profesores?",
    answer:
      "No, los potencia. Kampus es una herramienta de apoyo: personaliza la práctica, organiza el estudio y le da al docente datos claros del progreso de cada estudiante para intervenir a tiempo.",
  },
  {
    question: "¿Qué necesito para empezar?",
    answer:
      "Solo crear tu cuenta gratis. En minutos tienes tu primera misión de estudio lista, sin tarjeta ni compromiso.",
  },
  {
    question: "¿Qué pasa cuando vence mi plan Pro?",
    answer:
      "No hay renovación automática: si no reportas otro pago, vuelves al plan Estudiante al vencer tu periodo. Tu cuenta, tu progreso y tus materiales se quedan intactos.",
  },
] as const;

export type LandingSectionId = (typeof LANDING_SECTIONS)[number]["id"];
