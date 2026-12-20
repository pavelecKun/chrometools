<?php
/**
 * Endpoint público para la extensión Chrome "Radar Cultural Ecuador".
 * Colocar en: https://musicantes.ec/api/cultural/v1/feed.php
 */
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Cache-Control: public, max-age=900');

$cacheFile = __DIR__ . '/cache-feed.json';
$cacheTtlSeconds = 900; // 15 minutos

if (file_exists($cacheFile) && (time() - filemtime($cacheFile)) < $cacheTtlSeconds) {
    readfile($cacheFile);
    exit;
}

// Configura aquí las credenciales de tu base MySQL en Musicantes
$dsn = getenv('MUSICANTES_DB_DSN') ?: 'mysql:host=localhost;dbname=musicantes_cultural;charset=utf8mb4';
$dbUser = getenv('MUSICANTES_DB_USER') ?: 'root';
$dbPass = getenv('MUSICANTES_DB_PASS') ?: '';

try {
    $pdo = new PDO($dsn, $dbUser, $dbPass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);

    $stmt = $pdo->query("
        SELECT * FROM cultural_items
        WHERE estado = 'publicado'
          AND (fecha_cierre IS NULL OR fecha_cierre >= CURDATE() OR section IN ('noticias', 'servicios'))
        ORDER BY destacado DESC, COALESCE(fecha_cierre, fecha_inicio, fecha) DESC
    ");

    $payload = [
        'version' => time(),
        'updatedAt' => date(DATE_ATOM),
        'source' => 'Musicantes Radar Cultural Ecuador',
        'oportunidades' => [],
        'agenda' => [],
        'noticias' => [],
        'servicios' => [],
    ];

    foreach ($stmt->fetchAll() as $row) {
        $section = $row['section'];
        $item = [
            'id' => $row['id'],
            'titulo' => $row['titulo'],
            'disciplinas' => json_decode($row['disciplinas'] ?: '["general"]', true),
            'ciudad' => $row['ciudad'],
            'resumen' => $row['resumen'],
            'url_oficial' => $row['url_oficial'],
        ];

        if ($row['tipo']) $item['tipo'] = $row['tipo'];
        if ($row['institucion']) $item['institucion'] = $row['institucion'];
        if ($row['fuente']) $item['fuente'] = $row['fuente'];
        if ($row['alcance']) $item['alcance'] = $row['alcance'];
        if ($row['fecha']) $item['fecha'] = $row['fecha'];
        if ($row['fecha_inicio']) $item['fecha_inicio'] = $row['fecha_inicio'];
        if ($row['fecha_cierre']) $item['fecha_cierre'] = $row['fecha_cierre'];
        if ($row['hora']) $item['hora'] = $row['hora'];
        if ($row['lugar']) $item['lugar'] = $row['lugar'];
        if ($row['precio']) $item['precio'] = $row['precio'];
        if ($row['monto_o_beneficio']) $item['monto_o_beneficio'] = $row['monto_o_beneficio'];
        if ($row['contacto']) $item['contacto'] = $row['contacto'];
        if ($row['contenido']) $item['contenido'] = $row['contenido'];
        $item['destacado'] = (bool) $row['destacado'];

        $payload[$section][] = $item;
    }

    $json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    file_put_contents($cacheFile, $json);
    echo $json;
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['error' => 'No se pudo generar el feed cultural.']);
}
