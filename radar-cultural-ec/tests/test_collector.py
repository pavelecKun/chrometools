import sys
import unittest
from datetime import date
from pathlib import Path

COLLECTOR_DIR = Path(__file__).resolve().parents[1] / "collector"
sys.path.insert(0, str(COLLECTOR_DIR))

import collect  # noqa: E402


class CollectorTests(unittest.TestCase):
    def test_classify_disciplines_and_opportunity_type(self):
        self.assertEqual(
            collect.classify_disciplines("Convocatoria nacional de orquesta y composición musical"),
            ["musica"],
        )
        self.assertEqual(
            collect.classify_disciplines("Encuentro de danza contemporánea y teatro físico"),
            ["teatro", "danza"],
        )
        self.assertEqual(
            collect.classify_opportunity_type("Becas de doctorado en artes en Alemania"),
            "doctorado",
        )
        self.assertEqual(
            collect.classify_opportunity_type("Fondo concursable de fomento audiovisual"),
            "fondo_concursable",
        )

    def test_detect_city(self):
        self.assertEqual(collect.detect_city("Concierto en el Teatro Sucre de Quito"), "Quito")
        self.assertEqual(collect.detect_city("Bienal de arte en Cuenca"), "Cuenca")
        self.assertEqual(collect.detect_city("Convocatoria abierta", "Nacional"), "Nacional")

    def test_parse_wp_json_items(self):
        source = {
            "id": "ifci",
            "name": "IFCI Ecuador",
            "section": "oportunidades",
            "default_type": "fondo_concursable",
            "default_disciplines": ["general"],
            "default_city": "Todo el Ecuador",
            "default_alcance": "Nacional",
        }
        posts = [
            {
                "link": "https://www.creatividad.gob.ec/convocatoria-musica/",
                "title": {"rendered": "Fomento a la <strong>M&uacute;sica</strong> en Quito"},
                "excerpt": {"rendered": "<p>Beca para producci&oacute;n sonora.</p>"},
                "date": "2026-12-18T10:00:00",
            }
        ]
        items = collect.parse_wp_json_items(posts, source)
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["titulo"], "Fomento a la Música en Quito")
        self.assertEqual(items[0]["disciplinas"], ["musica"])
        self.assertEqual(items[0]["ciudad"], "Quito")
        self.assertEqual(items[0]["tipo"], "beca")

    def test_parse_rss_items(self):
        xml_bytes = b"""<?xml version="1.0" encoding="UTF-8"?>
        <rss version="2.0">
          <channel>
            <item>
              <title>Festival de Cine Independiente en Guayaquil</title>
              <link>https://example.ec/cine-gye</link>
              <description>Cortometrajes del litoral ecuatoriano.</description>
              <pubDate>Fri, 18 Dec 2026 12:00:00 +0000</pubDate>
            </item>
          </channel>
        </rss>"""
        source = {
            "id": "cce",
            "name": "CCE",
            "section": "noticias",
            "default_disciplines": ["general"],
            "default_city": "Nacional",
        }
        items = collect.parse_rss_items(xml_bytes, source)
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["disciplinas"], ["cine"])
        self.assertEqual(items[0]["ciudad"], "Guayaquil")
        self.assertEqual(items[0]["fecha"], "2026-12-18")

    def test_merge_and_dedupe_filters_expired_and_prioritizes_manual(self):
        today = date(2026, 12, 20)
        manual = {
            "oportunidades": [
                {
                    "id": "manual-1",
                    "titulo": "Manual vigente",
                    "fecha_cierre": "2027-01-10",
                    "url_oficial": "https://example.ec/1",
                },
                {
                    "id": "manual-expired",
                    "titulo": "Manual vencida",
                    "fecha_cierre": "2026-12-15",
                    "url_oficial": "https://example.ec/old",
                },
            ],
            "agenda": [],
            "noticias": [],
            "servicios": [],
        }
        scraped = {
            "oportunidades": [
                {
                    "id": "scraped-dup",
                    "titulo": "Duplicado por URL",
                    "fecha_cierre": "2027-01-10",
                    "url_oficial": "https://example.ec/1/",
                },
                {
                    "id": "scraped-new",
                    "titulo": "Nueva beca",
                    "fecha_cierre": "2027-02-01",
                    "url_oficial": "https://example.ec/2",
                },
            ],
            "agenda": [],
            "noticias": [],
            "servicios": [],
        }
        feed = collect.merge_and_dedupe(manual, scraped, today=today)
        ids = [x["id"] for x in feed["oportunidades"]]
        self.assertEqual(ids, ["manual-1", "scraped-new"])

    def test_parse_tribe_events(self):
        payload = {
            "events": [
                {
                    "title": "Cinema en Guayaquil",
                    "url": "https://afguayaquil.org.ec/af/event/cinema-en-guayaquil/",
                    "start_date": "2027-01-15 19:00:00",
                    "end_date": "2027-01-15 21:00:00",
                    "description": "<p>Proyección de cine francés contemporáneo.</p>",
                    "venue": {"venue": "Auditorio AF Guayaquil"},
                }
            ]
        }
        source = {
            "id": "af-gye",
            "name": "Alianza Francesa de Guayaquil",
            "section": "agenda",
            "default_disciplines": ["cine"],
            "default_city": "Guayaquil",
        }
        items = collect.parse_tribe_events(payload, source)
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["fecha_inicio"], "2027-01-15")
        self.assertEqual(items[0]["lugar"], "Auditorio AF Guayaquil")
        self.assertEqual(items[0]["disciplinas"], ["cine"])

    def test_parse_mec_events_extracts_jsonld_and_filters_old(self):
        posts = [
            {
                "link": "https://asociacion-humboldt.org.ec/events/erase-una-vez/",
                "title": {"rendered": "Érase una vez en Quito"},
                "excerpt": {"rendered": "<p>Concierto y narración.</p>"},
                "date": "2026-11-30T15:36:46",
            },
            {
                "link": "https://centroaleman.org/eventos/viejo/",
                "title": {"rendered": "Evento histórico 2024"},
                "excerpt": {"rendered": "<p>Archivo.</p>"},
                "date": "2026-11-23T14:39:24",
            },
        ]
        source = {
            "id": "humboldt",
            "name": "Asociación Humboldt",
            "section": "agenda",
            "default_disciplines": ["cine"],
            "default_city": "Quito",
            "max_age_days": 30,
        }
        fake_pages = {
            "https://asociacion-humboldt.org.ec/events/erase-una-vez/": (
                '<script type="application/ld+json">{"@type":"Event","startDate":"2026-12-16T16:30:00-05:00",'
                '"endDate":"2026-12-16","location":{"name":"Sala Humboldt"}}</script>'
            ),
            "https://centroaleman.org/eventos/viejo/": (
                '<script type="application/ld+json">{"@type":"Event","startDate":"2024-10-03","endDate":"2024-10-03"}</script>'
            ),
        }
        orig_get = collect.http_get_bytes
        collect.http_get_bytes = lambda url, timeout=15: fake_pages[url].encode("utf-8")
        try:
            items = collect.parse_mec_events(posts, source, today=date(2026, 12, 22))
        finally:
            collect.http_get_bytes = orig_get

        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["fecha_inicio"], "2026-12-16")
        self.assertEqual(items[0]["lugar"], "Sala Humboldt")

    def test_parse_wp_page_agenda(self):
        pages = [
            {
                "link": "https://www.afquito.org.ec/agenda-cultural/",
                "modified": "2026-11-10T16:08:34",
                "title": {"rendered": "Agenda Cultural"},
                "content": {
                    "rendered": (
                        "<h2>NOVIEMBRE | PROGRAMA CULTURAL</h2>"
                        "<p>Ciclos de cine y artes digitales.</p>"
                        '<a href="https://www.afquito.org.ec/wp-content/uploads/2026/11/prog.pdf">Descargar</a>'
                    )
                },
            }
        ]
        source = {
            "id": "af-quito",
            "name": "Alianza Francesa de Quito",
            "section": "agenda",
            "default_disciplines": ["cine"],
            "default_city": "Quito",
            "default_venue": "Alianza Francesa de Quito",
        }
        items = collect.parse_wp_page_agenda(pages, source)
        self.assertEqual(len(items), 1)
        self.assertIn("NOVIEMBRE | PROGRAMA CULTURAL", items[0]["titulo"])
        self.assertEqual(items[0]["fecha_inicio"], "2026-11-10")
        self.assertIn("prog.pdf", items[0]["contenido"])

    def test_parse_fomento_ifaic_filters_closed_and_extracts_active(self):
        html = """
        <div class="citem 2026 Cerrado Todaslasartes">
          <a href="concursoDetalle?hash=aaa111">
            <div class="badge">Cerrado</div>
            <h4>Concurso 2026</h4>
            <p class="text-primary">CONVOCATORIA CERRADA</p>
          </a>
        </div>
        <div class="citem 2026 Iniciado Todaslasartes">
          <a href="concursoDetalle?hash=bbb222">
            <div class="badge">Iniciado</div>
            <h4>Concurso 2026</h4>
            <p class="text-primary">FORMACIÓN DE PÚBLICOS PARA AUDIENCIAS DEL FUTURO</p>
          </a>
        </div>
        """
        source = {
            "id": "ifaic-fomento",
            "name": "IFAIC — Sistema de Fomento Cultural",
            "section": "oportunidades",
            "default_type": "fondo_concursable",
            "default_disciplines": ["general"],
            "default_city": "Todo el Ecuador",
            "default_alcance": "Nacional",
        }
        items = collect.parse_fomento_ifaic(["[]", html], source)
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["titulo"], "FORMACIÓN DE PÚBLICOS PARA AUDIENCIAS DEL FUTURO")
        self.assertEqual(
            items[0]["url_oficial"],
            "https://fomento.culturaypatrimonio.gob.ec/concursoDetalle?hash=bbb222",
        )

    def test_parse_apify_instagram_extracts_date_time_and_title(self):
        posts = [
            {
                "url": "https://www.instagram.com/creatividad_ec/p/DhOGjL7JFFH/",
                "ownerUsername": "creatividad_ec",
                "timestamp": "2026-12-21T20:00:00.000Z",
                "caption": (
                    "Taller virtual de Mentoría Especializada Itinerante\n"
                    "Martes 22 de diciembre a las 15:00 por Zoom.\n"
                    "#IFAIC #Cultura"
                ),
            }
        ]
        source = {
            "id": "apify-ig",
            "name": "Agenda Instagram",
            "account_names": {"creatividad_ec": "IFAIC"},
            "section": "agenda",
            "default_disciplines": ["general"],
            "default_city": "Nacional",
        }
        items = collect.parse_apify_instagram(posts, source, ref_today=date(2026, 12, 22))
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["institucion"], "IFAIC")
        self.assertEqual(items[0]["fecha_inicio"], "2026-12-22")
        self.assertEqual(items[0]["hora"], "15:00")
        self.assertIn("Mentoría Especializada Itinerante", items[0]["titulo"])

    def test_parse_apify_facebook_and_filter_non_events(self):
        posts = [
            {
                "url": "https://www.facebook.com/CochaEscena/posts/111",
                "pageName": "CochaEscena",
                "time": "2026-07-29T01:23:38.000Z",
                "text": (
                    "🎶 Te invitamos a la inauguración del Colchón Musical.\n"
                    "Sábado 1 de agosto a las 4:30 pm\n"
                    "Otavalo, Casa de Artes Cocha Escena"
                ),
            },
            {
                "url": "https://www.facebook.com/CochaEscena/posts/222",
                "pageName": "CochaEscena",
                "time": "2026-08-01T12:00:00.000Z",
                "text": "Nuestro más sentido pésame a la familia por el fallecimiento de un gran maestro del teatro.",
            },
            {
                "url": "https://www.facebook.com/CochaEscena/posts/333",
                "pageName": "CochaEscena",
                "time": "2026-08-02T12:00:00.000Z",
                "text": "¡Felicitaciones a todos los artistas en su día! Feliz cumpleaños a nuestra directora.",
            },
            {
                "url": "https://www.facebook.com/CochaEscena/posts/444",
                "pageName": "CochaEscena",
                "time": "2026-08-03T12:00:00.000Z",
                "text": "🎭🎭🎭🙌🙌🙌",
            },
        ]
        source = {
            "id": "apify-fb",
            "name": "Agenda Facebook",
            "account_names": {"cochaescena": "Casa de Artes Cocha Escena"},
            "section": "agenda",
            "default_disciplines": ["teatro", "musica"],
            "default_city": "Otavalo",
            "default_venue": "Casa de Artes Cocha Escena · Otavalo",
        }
        items = collect.parse_apify_facebook(posts, source, ref_today=date(2026, 7, 29))
        self.assertEqual(len(items), 3)
        filtered = [it for it in items if collect.is_event_item(it)]
        self.assertEqual(len(filtered), 1)
        self.assertEqual(filtered[0]["institucion"], "Casa de Artes Cocha Escena")
        self.assertEqual(filtered[0]["fecha_inicio"], "2026-08-01")
        self.assertEqual(filtered[0]["hora"], "16:30")
        self.assertEqual(filtered[0]["ciudad"], "Otavalo")

    def test_parse_html_events_excludes_category_paths_and_extracts_date(self):
        raw_html = (
            '<a href="/eventos/categoria/teatro">Cat</a>'
            '<a href="/eventos/este-fin-de-semana">Resumen</a>'
            '<a href="/eventos/obra-teatro-loja">Obra</a>'
        )
        detail_html = (
            "<html><head>"
            "<meta name='description' content='Función el martes, 29 de diciembre de 2026 en Teatro Segundo Cueva Celi.'>"
            "</head><body><h1>Cicatrices de Cristal</h1></body></html>"
        )
        source = {
            "id": "agenda-loja",
            "name": "Agenda Cultural Loja",
            "url": "https://agendaculturalloja.com/eventos",
            "path_filter": "/eventos/",
            "exclude_paths": ["/categoria/", "/este-fin-de-semana"],
            "default_disciplines": ["teatro"],
            "default_city": "Loja",
            "default_venue": "Teatro Segundo Cueva Celi · Loja",
        }
        orig_get = collect.http_get_bytes
        collect.http_get_bytes = lambda url, timeout=12: detail_html.encode("utf-8")
        try:
            items = collect.parse_html_events(raw_html, source)
        finally:
            collect.http_get_bytes = orig_get
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["titulo"], "Cicatrices de Cristal")
        self.assertEqual(items[0]["fecha_inicio"], "2026-12-29")
        self.assertEqual(items[0]["ciudad"], "Loja")


if __name__ == "__main__":
    unittest.main()
