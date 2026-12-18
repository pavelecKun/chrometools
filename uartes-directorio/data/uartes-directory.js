/**
 * Catálogo de enlaces oficiales y correos públicos de la
 * Universidad de las Artes (UArtes) — Guayaquil, Ecuador.
 */
(function (global) {
  'use strict';

  const UARTES_ITEMS = [
    // Correos públicos
    {
      category: 'correos',
      title: 'Admisiones y Postulaciones',
      subtitle: 'Consultas sobre ingreso, postulación y reconsideraciones',
      email: 'admisiones@uartes.edu.ec',
      url: 'https://admisiones.uartes.edu.ec/',
      tags: 'admisiones ingreso postulacion correo'
    },
    {
      category: 'correos',
      title: 'Escuela de Posgrados',
      subtitle: 'Maestrías · WhatsApp +593 98 432 0379',
      email: 'informacion.posgrados@uartes.edu.ec',
      phone: '+593984320379',
      url: 'https://www.uartes.edu.ec/sitio/',
      tags: 'posgrados maestrias whatsapp correo'
    },
    {
      category: 'correos',
      title: 'Biblioteca de las Artes',
      subtitle: 'Pichincha y Aguirre, esquina · Servicios bibliográficos',
      email: 'biblioteca@uartes.edu.ec',
      url: 'https://biblioteca.uartes.edu.ec/',
      tags: 'biblioteca libros repositorio correo'
    },
    {
      category: 'correos',
      title: 'MZ14 Centro de Producción e Innovación',
      subtitle: 'Av. 9 de Octubre y Panamá · Agenda y espacios',
      email: 'mz14@uartes.edu.ec',
      url: 'https://mz14.uartes.edu.ec/',
      tags: 'mz14 produccion audio cine galeria correo'
    },
    {
      category: 'correos',
      title: 'Dirección de Comunicación',
      subtitle: 'Prensa, difusión institucional y medios',
      email: 'direccion.comunicacion@uartes.edu.ec',
      url: 'https://www.uartes.edu.ec/sitio/contacto/',
      tags: 'comunicacion prensa medios correo'
    },
    {
      category: 'correos',
      title: 'Escuela de Artes Sonoras (Contacto)',
      subtitle: 'Artes Musicales y Sonoras · Producción Musical',
      email: 'escuela.artes-sonoras@uartes.edu.ec',
      url: 'https://www.uartes.edu.ec/sitio/',
      tags: 'sonoras musica audio produccion correo'
    },
    {
      category: 'correos',
      title: 'Escuela de Literatura (Contacto)',
      subtitle: 'Creación literaria, edición y gestión cultural',
      email: 'escuela.literatura@uartes.edu.ec',
      url: 'https://www.uartes.edu.ec/sitio/',
      tags: 'literatura escritura edicion correo'
    },
    {
      category: 'correos',
      title: 'Conmutador General UArtes',
      subtitle: 'Antiguo Palacio de la Gobernación, Malecón y Aguirre',
      phone: '+59342590700',
      displayPhone: '+593-4-259-0700',
      url: 'https://www.uartes.edu.ec/sitio/contacto/',
      tags: 'telefono conmutador matriz guayaquil direccion'
    },

    // Escuelas y Formación
    {
      category: 'escuelas',
      title: 'Escuela de Artes Visuales',
      subtitle: 'Licenciatura en Artes Visuales',
      url: 'https://www.uartes.edu.ec/sitio/oferta-academica/',
      tags: 'artes visuales pintura escultura contemporaneo'
    },
    {
      category: 'escuelas',
      title: 'Escuela de Artes Sonoras',
      subtitle: 'Licenciatura en Artes Musicales y Sonoras',
      email: 'escuela.artes-sonoras@uartes.edu.ec',
      url: 'https://www.uartes.edu.ec/sitio/oferta-academica/',
      tags: 'artes sonoras musica sonido'
    },
    {
      category: 'escuelas',
      title: 'Escuela de Cine',
      subtitle: 'Licenciatura en Cine',
      url: 'https://www.uartes.edu.ec/sitio/oferta-academica/',
      tags: 'cine audiovisual realizacion guion'
    },
    {
      category: 'escuelas',
      title: 'Escuela de Literatura',
      subtitle: 'Licenciatura en Literatura',
      email: 'escuela.literatura@uartes.edu.ec',
      url: 'https://www.uartes.edu.ec/sitio/oferta-academica/',
      tags: 'literatura libros edicion'
    },
    {
      category: 'escuelas',
      title: 'Escuela de Artes Escénicas',
      subtitle: 'Licenciatura en Creación Teatral y Licenciatura en Danza',
      url: 'https://www.uartes.edu.ec/sitio/oferta-academica/',
      tags: 'teatro danza escenicas cuerpo'
    },
    {
      category: 'escuelas',
      title: 'Escuela de Pedagogía en Artes',
      subtitle: 'Licenciatura en Educación Artística Intercultural',
      url: 'https://www.uartes.edu.ec/sitio/oferta-academica/',
      tags: 'pedagogia educacion artistica intercultural'
    },

    // Producciones y Productos
    {
      category: 'producciones',
      title: 'MZ14 Centro de Producción e Innovación',
      subtitle: 'Sala de cine, estudios de audio, bóvedas y galerías',
      email: 'mz14@uartes.edu.ec',
      url: 'https://mz14.uartes.edu.ec/',
      tags: 'mz14 producciones cine audio galeria salon patrimonial'
    },
    {
      category: 'producciones',
      title: 'UArtes Ediciones (Editorial)',
      subtitle: 'Catálogo de libros impresos, digitales e investigación artística',
      url: 'https://www.uartes.edu.ec/sitio/',
      tags: 'editorial libros publicaciones catalogo productos'
    },
    {
      category: 'producciones',
      title: 'Radio UArtes',
      subtitle: 'Emisora universitaria en línea, podcasts y radionovelas',
      url: 'https://radio.uartes.edu.ec/',
      tags: 'radio podcasts audio emisora producciones'
    },
    {
      category: 'producciones',
      title: 'Biblioteca de las Artes',
      subtitle: 'Acervo bibliográfico, repositorio y mediación lectora',
      email: 'biblioteca@uartes.edu.ec',
      url: 'https://biblioteca.uartes.edu.ec/',
      tags: 'biblioteca catalogo repositorio tesis'
    },

    // Agenda y Trámites
    {
      category: 'agenda',
      title: 'AGUA — Agenda Cultural y Artística',
      subtitle: 'Calendario de eventos, exposiciones, cine, música y talleres',
      url: 'https://www.uartes.edu.ec/sitio/agua/',
      tags: 'agenda eventos calendario cultura exposiciones conciertos'
    },
    {
      category: 'agenda',
      title: 'Sitio Web Principal UArtes',
      subtitle: 'Noticias, convocatorias, transparencia y vida universitaria',
      url: 'https://www.uartes.edu.ec/',
      tags: 'inicio web principal noticias convocatorias'
    },
    {
      category: 'agenda',
      title: 'Portal de Admisiones',
      subtitle: 'Postulaciones, cronograma y requisitos de ingreso',
      email: 'admisiones@uartes.edu.ec',
      url: 'https://admisiones.uartes.edu.ec/',
      tags: 'admisiones inscripcion cronograma'
    },
    {
      category: 'agenda',
      title: 'SGA — Sistema de Gestión Académica',
      subtitle: 'Plataforma académica para estudiantes y docentes',
      url: 'https://sga.uartes.edu.ec/',
      tags: 'sga sistema gestion academica notas matriculas'
    },
    {
      category: 'agenda',
      title: 'UArtes en Línea',
      subtitle: 'Preinscripciones y trámites académicos en línea',
      url: 'https://enlinea.uartes.edu.ec/',
      tags: 'enlinea tramites preinscripcion'
    },
    {
      category: 'agenda',
      title: 'Formulario de Contacto Oficial',
      subtitle: 'Canal web de atención ciudadana e institucional',
      url: 'https://www.uartes.edu.ec/sitio/contacto/',
      tags: 'contacto formulario atencion'
    }
  ];

  global.UARTES_ITEMS = UARTES_ITEMS;
})(window);
