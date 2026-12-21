<?php
/**
 * Endpoint seguro para recibir comentarios y sugerencias desde la extensión
 * "Radar Cultural Ecuador" hacia Musicantes (GitHub Issues y/o correo).
 *
 * Subir a: https://apps.musicantesec.com/radar-cultural/sugerencia.php
 * Variables opcionales en el servidor:
 *   MUSICANTES_GH_TOKEN  -> Token fine-grained de GitHub con permiso Issues:write en pavelecKun/chrometools
 *   MUSICANTES_GH_REPO   -> Por defecto "pavelecKun/chrometools"
 *   MUSICANTES_MAIL_TO   -> Por defecto "info@musicantesec.com"
 */
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Método no permitido.']);
    exit;
}

// 1. Rate limit simple por IP (máx. 5 envíos cada 15 minutos)
$ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
$rateDir = sys_get_temp_dir() . '/radar_cultural_rate';
if (!is_dir($rateDir)) {
    @mkdir($rateDir, 0755, true);
}
$rateFile = $rateDir . '/' . hash('sha256', $ip) . '.json';
$now = time();
$window = 900;
$maxHits = 5;
$hits = [];

if (is_file($rateFile)) {
    $rawHits = json_decode((string) @file_get_contents($rateFile), true);
    if (is_array($rawHits)) {
        $hits = array_values(array_filter($rawHits, static fn($t) => is_int($t) && ($now - $t) < $window));
    }
}

if (count($hits) >= $maxHits) {
    http_response_code(429);
    echo json_encode(['ok' => false, 'error' => 'Demasiados envíos recientes. Intenta en unos minutos.']);
    exit;
}

// 2. Leer y validar JSON de entrada
$rawBody = (string) file_get_contents('php://input');
if (strlen($rawBody) > 16384) {
    http_response_code(413);
    echo json_encode(['ok' => false, 'error' => 'El mensaje es demasiado largo.']);
    exit;
}

$data = json_decode($rawBody, true);
if (!is_array($data)) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Formato JSON inválido.']);
    exit;
}

// 3. Honeypot anti-bots: si el campo oculto viene lleno, fingir éxito sin enviar nada
if (!empty(trim((string) ($data['website'] ?? '')))) {
    echo json_encode(['ok' => true, 'message' => 'Gracias por tu sugerencia.']);
    exit;
}

$allowedTypes = [
    'beca' => 'Añadir beca, doctorado o fondo concursable',
    'evento' => 'Añadir evento o agenda cultural',
    'fuente_nueva' => 'Añadir nueva fuente (RSS / WordPress / web)',
    'retirar_fuente' => 'Corregir o retirar una fuente existente',
    'general' => 'Comentario general',
];

$tipoKey = (string) ($data['tipo'] ?? 'general');
$tipoLabel = $allowedTypes[$tipoKey] ?? $allowedTypes['general'];

$safeStrlen = static fn(string $s): int => function_exists('mb_strlen') ? mb_strlen($s, 'UTF-8') : strlen($s);
$safeSubstr = static fn(string $s, int $len): string => function_exists('mb_substr') ? mb_substr($s, 0, $len, 'UTF-8') : substr($s, 0, $len);

$ciudad = $safeSubstr(trim(strip_tags((string) ($data['ciudad'] ?? ''))), 80);
$detalle = $safeSubstr(trim(strip_tags((string) ($data['detalle'] ?? ''))), 1500);
$urlRaw = trim((string) ($data['url_oficial'] ?? ''));

if ($safeStrlen($detalle) < 10) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'error' => 'Cuéntanos un poco más en el mensaje (mínimo 10 caracteres).']);
    exit;
}

$urlSegura = '';
if ($urlRaw !== '') {
    $validUrl = filter_var($urlRaw, FILTER_VALIDATE_URL);
    if ($validUrl === false || !preg_match('#^https?://#i', $validUrl)) {
        http_response_code(422);
        echo json_encode(['ok' => false, 'error' => 'El enlace debe empezar por https:// o http://.']);
        exit;
    }
    $urlSegura = $validUrl;
}

$hits[] = $now;
@file_put_contents($rateFile, json_encode($hits));

// 4. Construir contenido limpio (sin HTML ejecutable)
$title = '[Sugerencia] ' . $tipoLabel . ($ciudad !== '' ? " ({$ciudad})" : '');
$markdownBody = implode("\n\n", array_filter([
    "**Tipo:** {$tipoLabel}",
    $ciudad !== '' ? "**Ciudad / Alcance:** {$ciudad}" : null,
    $urlSegura !== '' ? "**Enlace oficial:** {$urlSegura}" : null,
    "**Detalle:**\n{$detalle}",
    "_Enviado desde la extensión Radar Cultural Ecuador._",
]));

$ghToken = getenv('MUSICANTES_GH_TOKEN') ?: '';
$ghRepo = getenv('MUSICANTES_GH_REPO') ?: 'pavelecKun/chrometools';
$mailTo = getenv('MUSICANTES_MAIL_TO') ?: 'info@musicantesec.com';

$delivered = false;

// 5A. Crear Issue en GitHub si el token está configurado en el servidor
if ($ghToken !== '' && function_exists('curl_init')) {
    $ch = curl_init("https://api.github.com/repos/{$ghRepo}/issues");
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST => true,
        CURLOPT_TIMEOUT => 12,
        CURLOPT_HTTPHEADER => [
            'Accept: application/vnd.github+json',
            'Authorization: Bearer ' . $ghToken,
            'User-Agent: MusicantesRadarCultural/1.0',
            'Content-Type: application/json',
        ],
        CURLOPT_POSTFIELDS => json_encode([
            'title' => $title,
            'body' => $markdownBody,
            'labels' => ['audiencia', 'radar-cultural'],
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
    ]);
    $resp = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($status >= 200 && $status < 300) {
        $delivered = true;
    }
}

// 5B. Respaldo por correo si mail() está habilitado en el servidor
if (!$delivered && function_exists('mail')) {
    $subject = '=?UTF-8?B?' . base64_encode($title) . '?=';
    $headers = implode("\r\n", [
        'From: Radar Cultural EC <no-reply@musicantesec.com>',
        'Content-Type: text/plain; charset=UTF-8',
    ]);
    $delivered = @mail($mailTo, $subject, $markdownBody, $headers);
}

// 5C. Respaldo local fuera de la raíz web (no accesible por HTTP) si no hay mail() ni token GitHub aún
if (!$delivered) {
    $privateDir = dirname(__DIR__, 2);
    $logFile = is_writable($privateDir)
        ? $privateDir . '/radar_cultural_mensajes.jsonl'
        : sys_get_temp_dir() . '/radar_cultural_mensajes.jsonl';
    $logEntry = json_encode([
        'date' => date(DATE_ATOM),
        'tipo' => $tipoKey,
        'ciudad' => $ciudad,
        'url_oficial' => $urlSegura,
        'detalle' => $detalle,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if (@file_put_contents($logFile, $logEntry . "\n", FILE_APPEND | LOCK_EX) !== false) {
        $delivered = true;
    }
}

if (!$delivered) {
    http_response_code(502);
    echo json_encode([
        'ok' => false,
        'error' => 'No se pudo entregar el mensaje en este momento. Escríbenos a info@musicantesec.com.',
    ]);
    exit;
}

echo json_encode([
    'ok' => true,
    'message' => '¡Mensaje enviado! Lo revisaremos pronto en Musicantes.',
]);
