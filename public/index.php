<?php
/**
 * Dynamic SEO & Open Graph Injector (Multi-Community Safe)
 * Serves compiled index.html with live SEO Title, Description, Canonical URL,
 * and Site Logo loaded from this site's own /api.php/content/main endpoint.
 * Zero hardcoded organization names or database credentials.
 */

$htmlFile = __DIR__ . '/index.html';
if (!is_file($htmlFile)) {
    http_response_code(404);
    echo "index.html not found";
    exit;
}

$html = file_get_contents($htmlFile);
$scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
$host = $_SERVER['HTTP_HOST'] ?? '';
$origin = $host ? ($scheme . '://' . $host) : '';

$cacheFile = rtrim(sys_get_temp_dir(), '/\\') . DIRECTORY_SEPARATOR . 'community_seo_' . md5($host ?: __DIR__) . '.json';
$forceRefresh = isset($_GET['refresh_seo']);
$cacheTtl = 300; // 5 minutes

$cfg = null;

if (!$forceRefresh && is_file($cacheFile) && (time() - filemtime($cacheFile) < $cacheTtl)) {
    $cached = json_decode(@file_get_contents($cacheFile), true);
    if (is_array($cached)) {
        $cfg = $cached;
    }
}

if ($cfg === null && $origin) {
    $apiUrl = $origin . '/api.php/content/main';
    $raw = false;
    if (function_exists('curl_init')) {
        $ch = curl_init($apiUrl);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
        curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 2);
        curl_setopt($ch, CURLOPT_TIMEOUT, 3);
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
        $raw = curl_exec($ch);
        curl_close($ch);
    } else {
        $ctx = stream_context_create(['http' => ['timeout' => 2]]);
        $raw = @file_get_contents($apiUrl, false, $ctx);
    }

    if ($raw) {
        $doc = json_decode($raw, true);
        $jsonStr = $doc['fields']['data']['stringValue'] ?? null;
        if (is_string($jsonStr)) {
            $parsed = json_decode($jsonStr, true);
            if (is_array($parsed)) {
                $cfg = $parsed;
                @file_put_contents($cacheFile, json_encode($cfg));
            }
        }
    }
}

if ($forceRefresh) {
    header('Content-Type: application/json');
    header('Cache-Control: no-cache, no-store, must-revalidate');
    echo json_encode(['ok' => true, 'refreshed' => is_array($cfg)]);
    exit;
}

if (is_array($cfg)) {
    $esc = function ($s) {
        return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
    };

    $orgName   = trim((string)($cfg['trust']['name'] ?? ''));
    $title     = trim((string)($cfg['seoTitle'] ?? ($orgName ? ($orgName . ' | Official Community Portal') : '')));
    $desc      = trim((string)($cfg['seoDescription'] ?? ''));
    $keywords  = trim((string)($cfg['seoKeywords'] ?? ''));
    $author    = trim((string)($cfg['seoAuthor'] ?? $orgName));
    $canonical = trim((string)($cfg['seoCanonical'] ?? ($origin ? $origin . '/' : '')));
    $ogTitle   = trim((string)($cfg['seoOgTitle'] ?? $title));
    $ogDesc    = trim((string)($cfg['seoOgDesc'] ?? $desc));

    // Resolve logo URL (supports trust.logo object {url:...} or string, media:// IDs via mediaLibrary or template_assets API, and relative paths)
    $logoField = $cfg['trust']['logo'] ?? '';
    $rawLogo = '';
    if (is_array($logoField)) {
        $rawLogo = trim((string)($logoField['url'] ?? $logoField['imageUrl'] ?? $logoField['src'] ?? ''));
    } elseif (is_string($logoField)) {
        $rawLogo = trim($logoField);
    }

    if (strpos($rawLogo, 'media://') === 0) {
        $mId = substr($rawLogo, 8);
        $resolvedMedia = '';
        if (!empty($cfg['mediaLibrary']) && is_array($cfg['mediaLibrary'])) {
            foreach ($cfg['mediaLibrary'] as $item) {
                if (($item['id'] ?? '') === $mId && !empty($item['url'])) {
                    $resolvedMedia = trim((string)$item['url']);
                    break;
                }
            }
        }
        if ($resolvedMedia === '' && $origin && $mId !== '') {
            $assetUrl = $origin . '/api.php/template_assets/' . rawurlencode($mId);
            $aRaw = false;
            if (function_exists('curl_init')) {
                $ch = curl_init($assetUrl);
                curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
                curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
                curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 2);
                curl_setopt($ch, CURLOPT_TIMEOUT, 2);
                curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
                $aRaw = curl_exec($ch);
                curl_close($ch);
            } else {
                $ctx = stream_context_create(['http' => ['timeout' => 2]]);
                $aRaw = @file_get_contents($assetUrl, false, $ctx);
            }
            if ($aRaw) {
                $aDoc = json_decode($aRaw, true);
                $aStr = $aDoc['fields']['data']['stringValue'] ?? null;
                if (is_string($aStr)) {
                    $aParsed = json_decode($aStr, true);
                    if (is_array($aParsed) && !empty($aParsed['url'])) {
                        $resolvedMedia = trim((string)$aParsed['url']);
                    }
                }
            }
        }
        $rawLogo = $resolvedMedia;
    }

    $logoUrl = '';
    if ($rawLogo !== '' && $rawLogo !== 'Array' && stripos($rawLogo, 'data:') !== 0 && stripos($rawLogo, 'media://') !== 0) {
        if (preg_match('#^https?://#i', $rawLogo)) {
            $logoUrl = $rawLogo;
        } elseif ($origin) {
            $logoUrl = $origin . '/' . ltrim($rawLogo, '/');
        }
    }

    if ($title !== '') {
        $html = preg_replace('#<title>.*?</title>#is', '<title>' . $esc($title) . '</title>', $html, 1);
    }

    $replaceMeta = function ($htmlStr, $attr, $name, $val) use ($esc) {
        if ($val === '') return $htmlStr;
        $pattern = '#<meta\s+' . $attr . '=["\']' . preg_quote($name, '#') . '["\']\s+content=["\'][^"\']*["\']\s*/?>#i';
        $replacement = '<meta ' . $attr . '="' . $name . '" content="' . $esc($val) . '" />';
        return preg_replace($pattern, $replacement, $htmlStr, 1);
    };

    $html = $replaceMeta($html, 'name', 'description', $desc);
    $html = $replaceMeta($html, 'name', 'keywords', $keywords);
    $html = $replaceMeta($html, 'name', 'author', $author);
    $html = $replaceMeta($html, 'property', 'og:site_name', $orgName ?: $title);
    $html = $replaceMeta($html, 'property', 'og:url', $canonical);
    $html = $replaceMeta($html, 'property', 'og:title', $ogTitle);
    $html = $replaceMeta($html, 'property', 'og:description', $ogDesc);
    $html = $replaceMeta($html, 'name', 'twitter:url', $canonical);
    $html = $replaceMeta($html, 'name', 'twitter:title', $ogTitle);
    $html = $replaceMeta($html, 'name', 'twitter:description', $ogDesc);

    if ($canonical !== '') {
        $html = preg_replace('#<link\s+rel=["\']canonical["\']\s+href=["\'][^"\']*["\']\s*/?>#i', '<link rel="canonical" href="' . $esc($canonical) . '" />', $html, 1);
    }

    if ($logoUrl !== '') {
        $html = $replaceMeta($html, 'property', 'og:image', $logoUrl);
        $html = $replaceMeta($html, 'property', 'og:image:secure_url', $logoUrl);
        $html = $replaceMeta($html, 'property', 'og:image:alt', ($orgName ?: 'Site') . ' Logo');
        $html = $replaceMeta($html, 'name', 'thumbnail', $logoUrl);
        $html = $replaceMeta($html, 'name', 'msapplication-TileImage', $logoUrl);
        $html = $replaceMeta($html, 'name', 'twitter:image', $logoUrl);
        $html = preg_replace('#<link\s+rel=["\']image_src["\']\s+href=["\'][^"\']*["\']\s*/?>#i', '<link rel="image_src" href="' . $esc($logoUrl) . '" />', $html, 1);
        $html = preg_replace('#<link\s+rel=["\']icon["\'][^>]*href=["\'][^"\']*["\']\s*/?>#i', '<link rel="icon" type="image/png" href="' . $esc($logoUrl) . '" />', $html, 1);
        $html = preg_replace('#<link\s+rel=["\']apple-touch-icon["\']\s+href=["\'][^"\']*["\']\s*/?>#i', '<link rel="apple-touch-icon" href="' . $esc($logoUrl) . '" />', $html, 1);
    }

    // Update JSON-LD structured data dynamically
    if ($orgName !== '' || $desc !== '' || $logoUrl !== '') {
        $ld = [
            '@context' => 'https://schema.org',
            '@type' => 'NGO',
            'name' => $orgName ?: $title,
            'url' => $canonical,
            'logo' => $logoUrl ?: ($origin ? $origin . '/logo.png' : ''),
            'description' => $desc ?: $ogDesc
        ];
        $ldJson = json_encode($ld, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
        $html = preg_replace(
            '#<script\s+type=["\']application/ld\+json["\']>.*?</script>#is',
            "<script type=\"application/ld+json\">\n" . $ldJson . "\n</script>",
            $html,
            1
        );
    }
}

header('Content-Type: text/html; charset=UTF-8');
header('Cache-Control: no-cache, no-store, must-revalidate');
header('Pragma: no-cache');
header('Expires: 0');
echo $html;
