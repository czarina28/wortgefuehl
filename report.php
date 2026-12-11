<?php
declare(strict_types=1);
ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function reply(int $status, bool $ok, string $error = ''): never {
    http_response_code($status);
    echo json_encode($ok ? ['ok' => true] : ['ok' => false, 'error' => $error]);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    reply(405, false, 'method');
}
// Only accept JSON from the same site; no browser cross-origin access.
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$host = $_SERVER['HTTP_HOST'] ?? '';
$scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
if (($origin !== '' && $origin !== "$scheme://$host") ||
    ($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '') === 'cross-site') {
    reply(403, false, 'origin');
}
if (strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0])) !== 'application/json') {
    reply(415, false, 'content-type');
}
const MAX_BODY = 8192;
if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > MAX_BODY) {
    reply(413, false, 'too-large');
}
$raw = file_get_contents('php://input', false, null, 0, MAX_BODY + 1);
if ($raw === false || strlen($raw) > MAX_BODY) {
    reply(413, false, 'too-large');
}
try {
    $input = json_decode($raw, true, 8, JSON_THROW_ON_ERROR);
} catch (JsonException $e) {
    reply(400, false, 'invalid-json');
}
if (!is_array($input)) {
    reply(400, false, 'invalid-report');
}
$games = ['hangman', 'dictation', 'anagram', 'completion', 'building'];
$reasons = ['wrong_solution', 'missing_word', 'spelling', 'audio', 'gameplay', 'other'];
if (!in_array($input['game'] ?? null, $games, true) ||
    !in_array($input['reason'] ?? null, $reasons, true) ||
    !is_bool($input['completed'] ?? null)) {
    reply(400, false, 'invalid-report');
}
// Store only whitelisted, bounded fields. No IP, user agent, cookies or account data.
$record = [
    'time' => gmdate('c'),
    'game' => $input['game'],
    'reason' => $input['reason'],
    'completed' => $input['completed']
];
$limits = [
    'word' => 400, 'solution' => 400, 'puzzle' => 800, 'expected' => 400,
    'last_input' => 400, 'current_input' => 400, 'feedback' => 1200,
    'context' => 2000, 'comment' => 2000
];
foreach ($limits as $field => $limit) {
    $value = $input[$field] ?? null;
    if (!is_string($value) || strlen($value) > $limit) {
        reply(400, false, 'invalid-field');
    }
    $record[$field] = trim($value);
}
if ($record['word'] === '' || $record['solution'] === '') {
    reply(400, false, 'missing-word');
}
try {
    $line = json_encode($record, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n";
} catch (JsonException $e) {
    reply(400, false, 'invalid-text');
}

// A private, pre-created file outside the document root. No read endpoint.
$file = @fopen('/var/lib/wortgefuehl/reports.jsonl', 'c+b');
if ($file === false) {
    reply(503, false, 'storage-unavailable');
}
if (!flock($file, LOCK_EX)) {
    fclose($file);
    reply(503, false, 'storage-unavailable');
}
function closeAndReply($file, int $status, bool $ok, string $error = ''): never {
    flock($file, LOCK_UN);
    fclose($file);
    reply($status, $ok, $error);
}
if (fseek($file, 0, SEEK_END) !== 0 || ($size = ftell($file)) === false) {
    closeAndReply($file, 503, false, 'storage-unavailable');
}
if ($size + strlen($line) > 10 * 1024 * 1024) {
    closeAndReply($file, 503, false, 'storage-full');
}
// Global abuse ceiling: at most 60 stored reports per minute, without IP tracking.
// The last MiB contains at least the last 60 valid bounded records.
$offset = max(0, $size - 1024 * 1024);
if (fseek($file, $offset) !== 0) {
    closeAndReply($file, 503, false, 'storage-unavailable');
}
if ($offset > 0) {
    fgets($file); // skip partial first record
}
$recent = 0;
$cutoff = time() - 60;
while (($previous = fgets($file)) !== false) {
    $entry = json_decode($previous, true);
    if (is_array($entry) && is_string($entry['time'] ?? null) && strtotime($entry['time']) >= $cutoff) {
        if (++$recent >= 60) {
            closeAndReply($file, 429, false, 'rate-limit');
        }
    }
}
if (fseek($file, 0, SEEK_END) !== 0) {
    closeAndReply($file, 503, false, 'storage-unavailable');
}
if (fwrite($file, $line) !== strlen($line) || !fflush($file)) {
    ftruncate($file, $size);
    closeAndReply($file, 503, false, 'storage-unavailable');
}
closeAndReply($file, 201, true);
