// Estándares de sección para landings (v0).
// Si una sección declara data-pz-seccion="<clave>", Panelize ya sabe qué trae:
// el panel, la ayuda y el tutorial se preparan sin leer el detalle del HTML.
// El escaneo fino solo confirma la forma y ubica cada campo.
//
//   nombre    nombre para el cliente
//   ayuda     una frase que explica para qué sirve la sección
//   consejo   pista de redacción que se muestra en el tutorial
//   forma     campos que debe traer: tipo → mínimo
//   limites   largos por etiqueta cuando la sección pide otro distinto del ESTANDAR del núcleo
//   ayudas    pista por tipo de campo dentro de la sección

const contar = (campos) => {
  const n = {};
  const visitar = (f) => (f.tipo === 'lista' ? ((n.lista = (n.lista || 0) + 1), f.elementos.flat().forEach(visitar)) : (n[f.tipo] = (n[f.tipo] || 0) + 1));
  campos.forEach(visitar);
  n.texto = (n.texto || 0) + (n['texto-enriquecido'] || 0);
  return n;
};

const estandar = (def) => ({
  ...def,
  revisar(campos) {
    const n = contar(campos);
    return Object.entries(def.forma)
      .filter(([tipo, min]) => (n[tipo] || 0) < min)
      .map(([tipo, min]) => `debería traer al menos ${min} campo(s) de tipo ${tipo}.`);
  },
});

export const SECCIONES = {
  encabezado: estandar({
    nombre: 'Encabezado', ayuda: 'El menú de arriba. Puedes cambiar los textos del menú, no agregar páginas.',
    forma: { enlace: 1 }, limites: {}, ayudas: { enlace: 'Usa una o dos palabras por opción del menú.' },
  }),
  portada: estandar({
    nombre: 'Portada', ayuda: 'Lo primero que ve tu cliente. Di qué ofreces y cómo contactarte.',
    consejo: 'Un buen título dice qué haces y para quién en menos de 8 palabras.',
    forma: { titulo: 1, texto: 1, enlace: 1 }, limites: { p: 160 },
    ayudas: { titulo: 'Qué ofreces, en una frase corta.', texto: 'Por qué elegirte: entrega, precio, experiencia.', enlace: 'La acción principal; en Panamá suele ser WhatsApp.', imagen: 'Una foto real de tu negocio funciona mejor que una de banco de imágenes.' },
  }),
  beneficios: estandar({
    nombre: 'Beneficios', ayuda: 'Las razones para elegirte, en frases cortas.',
    forma: { titulo: 1, lista: 1 }, limites: { h2: 50, h3: 40, p: 120 },
    ayudas: { titulo: 'Un beneficio concreto, por ejemplo "Entrega en 24 horas".' },
  }),
  servicios: estandar({
    nombre: 'Servicios', ayuda: 'Lo que vendes. Cada elemento es un servicio o producto.',
    forma: { titulo: 1, lista: 1 }, limites: { h2: 50, h3: 40, p: 140 },
    ayudas: { titulo: 'Nombre del servicio como lo buscaría tu cliente.', numero: 'Solo el número; el símbolo de moneda lo pone la página.' },
  }),
  proceso: estandar({
    nombre: 'Cómo funciona', ayuda: 'Los pasos para contratarte, en orden.',
    forma: { titulo: 1, lista: 1 }, limites: { h2: 50, h3: 40, p: 120 }, ayudas: {},
  }),
  galeria: estandar({
    nombre: 'Galería', ayuda: 'Fotos de tu trabajo. Se recortan solas al tamaño correcto.',
    forma: { imagen: 1 }, limites: {}, ayudas: { imagen: 'Usa fotos horizontales y bien iluminadas.' },
  }),
  testimonios: estandar({
    nombre: 'Testimonios', ayuda: 'Lo que dicen tus clientes. Usa opiniones reales, con su permiso.',
    forma: { texto: 1 }, limites: { h2: 50, p: 200 }, ayudas: { texto: 'Copia la opinión tal como te la dieron.' },
  }),
  precios: estandar({
    nombre: 'Precios', ayuda: 'Tus planes o tarifas.',
    forma: { titulo: 1, numero: 1 }, limites: { h2: 50, h3: 30, p: 120 },
    ayudas: { numero: 'Solo el número; el símbolo de moneda lo pone la página.' },
  }),
  faq: estandar({
    nombre: 'Preguntas frecuentes', ayuda: 'Responde lo que más te preguntan por WhatsApp.',
    forma: { lista: 1 }, limites: { h3: 90, p: 300 }, ayudas: {},
  }),
  llamado: estandar({
    nombre: 'Llamado final', ayuda: 'El último empujón antes de que se vayan.',
    forma: { titulo: 1, enlace: 1 }, limites: { h2: 60, p: 120 }, ayudas: {},
  }),
  contacto: estandar({
    nombre: 'Contacto', ayuda: 'Cómo encontrarte. WhatsApp primero, luego correo.',
    forma: { titulo: 1, enlace: 1 }, limites: { h2: 40, p: 140 },
    ayudas: { enlace: 'Revisa que el número tenga el código 507.' },
  }),
  proyectos: estandar({
    nombre: 'Proyectos', ayuda: 'Tu portafolio. Cada tarjeta es un proyecto o una app.',
    consejo: 'Describe qué resolviste para el cliente, no solo qué hiciste.',
    forma: { titulo: 1, lista: 1 }, limites: { h1: 60, h2: 30, p: 160 },
    ayudas: { titulo: 'Nombre del proyecto como lo conoce el cliente.', texto: 'Qué hace el sitio o la app, en una o dos frases.', enlace: 'La dirección real del sitio publicado.', imagen: 'Captura de la página de inicio del proyecto.' },
  }),
  nosotros: estandar({
    nombre: 'Nosotros', ayuda: 'Quién está detrás del negocio y cómo trabaja.',
    forma: { titulo: 1, texto: 1 }, limites: { h1: 70, h2: 50, p: 260 }, ayudas: {},
  }),
  pie: estandar({
    nombre: 'Pie de página', ayuda: 'Datos legales y redes. Casi nunca cambia.',
    forma: {}, limites: {}, ayudas: {},
  }),
};
