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

    // Dynamic Open Graph override for Meghu Pushp newspaper edition links (?page=newspaper&edition=...)
    $isNewspaperShare = false;
    $reqPage = strtolower(trim((string)($_GET['page'] ?? '')));
    $reqEdition = trim((string)($_GET['edition'] ?? ''));
    if ($reqPage === 'newspaper') {
        $editions = null;
        $npCacheFile = rtrim(sys_get_temp_dir(), '/\\') . DIRECTORY_SEPARATOR . 'community_np_' . md5($host ?: __DIR__) . '.json';
        if (!$forceRefresh && is_file($npCacheFile) && (time() - filemtime($npCacheFile) < 60)) {
            $cachedNp = json_decode(@file_get_contents($npCacheFile), true);
            if (is_array($cachedNp)) $editions = $cachedNp;
        }

        if ($editions === null) {
            $npRaw = false;
            $sc = is_array($cfg['storageConfig'] ?? null) ? $cfg['storageConfig'] : [];
            $gdriveScript = trim((string)($sc['gdriveScriptUrl'] ?? ''));
            $gdriveRoot = trim((string)($sc['gdriveFolderId'] ?? ''));
            $npProvider = strtolower(trim((string)($sc['sections']['newspaper']['dataProvider'] ?? 'gdrive')));

            if ($npProvider === 'gdrive' && $gdriveScript !== '' && function_exists('curl_init')) {
                $ch = curl_init($gdriveScript);
                curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
                curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
                curl_setopt($ch, CURLOPT_POST, true);
                curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
                curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode([
                    'action' => 'dbRequest',
                    'collection' => 'newspaper',
                    'docId' => 'main',
                    'method' => 'GET',
                    'rootFolderId' => $gdriveRoot
                ]));
                curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 2);
                curl_setopt($ch, CURLOPT_TIMEOUT, 4);
                curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
                $npRaw = curl_exec($ch);
                curl_close($ch);
            }

            if (!$npRaw && $origin) {
                $npApiUrl = $origin . '/api.php/newspaper/main';
                if (function_exists('curl_init')) {
                    $ch = curl_init($npApiUrl);
                    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
                    curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
                    curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 2);
                    curl_setopt($ch, CURLOPT_TIMEOUT, 3);
                    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
                    $npRaw = curl_exec($ch);
                    curl_close($ch);
                } else {
                    $ctx = stream_context_create(['http' => ['timeout' => 2]]);
                    $npRaw = @file_get_contents($npApiUrl, false, $ctx);
                }
            }

            if ($npRaw) {
                $npDoc = json_decode($npRaw, true);
                $npStr = $npDoc['fields']['data']['stringValue'] ?? (is_string($npDoc['data'] ?? null) ? $npDoc['data'] : null);
                $npParsed = is_string($npStr) ? json_decode($npStr, true) : $npDoc;
                if (is_array($npParsed['editions'] ?? null)) {
                    $editions = $npParsed['editions'];
                    @file_put_contents($npCacheFile, json_encode($editions));
                }
            }
        }

        if (is_array($editions) && count($editions) > 0) {
            $matchedEd = null;
            foreach ($editions as $ed) {
                if (($ed['status'] ?? 'published') === 'draft') continue;
                if ($reqEdition !== '' && ($ed['id'] ?? '') === $reqEdition) {
                    $matchedEd = $ed;
                    break;
                }
                if ($matchedEd === null) $matchedEd = $ed;
            }

            if (is_array($matchedEd)) {
                $edSub = trim((string)($matchedEd['subject'] ?? 'Meghu Pushp Edition'));
                $edDate = trim((string)($matchedEd['date'] ?? ''));
                $edIssue = trim((string)($matchedEd['editionNo'] ?? ''));
                $edSummary = trim((string)($matchedEd['summary'] ?? ''));
                $edThumb = trim((string)($matchedEd['thumbnailUrl'] ?? ''));

                $cleanSummary = trim(preg_replace('/\*{1,2}/', '', $edSummary));
                $ogTitle = 'Meghu Pushp — ' . $edSub . ($edDate !== '' ? ' (' . $edDate . ')' : '');
                $title = $ogTitle;
                $ogDesc = $cleanSummary !== ''
                    ? $cleanSummary
                    : ('Tap to read ' . $edSub . ($edIssue !== '' ? ' • ' . $edIssue : '') . ' online.');
                $desc = $ogDesc;

                if ($origin) {
                    $canonical = $origin . '/?page=newspaper' . (!empty($matchedEd['id']) ? '&edition=' . rawurlencode($matchedEd['id']) : '');
                }
                if ($edThumb !== '' && preg_match('#^https?://#i', $edThumb)) {
                    // Use direct high-res Googleusercontent CDN URL so WhatsApp renders a crisp full-width banner
                    if (preg_match('#(?:id=|/d/)([a-zA-Z0-9_-]{15,})#', $edThumb, $gm) && stripos($edThumb, 'google') !== false) {
                        $logoUrl = 'https://lh3.googleusercontent.com/d/' . $gm[1] . '=s1600';
                    } else {
                        $logoUrl = $edThumb;
                    }
                    $isNewspaperShare = true;
                }
            }
        }
    }

    // Dynamic Open Graph override for Bandharan section links (?page=bandharan&section=...)
    $reqSection = trim((string)($_GET['section'] ?? ''));
    if ($reqPage === 'bandharan') {
        $ogTitle = 'મુંબઈ મેઘવાળ – વણકર જ્ઞાતિ બંધારણ — Social Rule Book';
        $title = $ogTitle;
        $ogDesc = 'Read official community Bandharan rules, chapters, and social guidelines online.';
        $desc = $ogDesc;
        if ($origin) {
            $canonical = $origin . '/?page=bandharan' . ($reqSection !== '' ? '&section=' . rawurlencode($reqSection) : '');
        }
    }

    // Dynamic Open Graph override for shared WhatsApp Notices & Official Letters (?page=notice&id=...)
    // Also serves inline base64 header thumbnails as real HTTPS images (?page=notice_img&id=...) for WhatsApp crawler!
    $reqNoticeId = trim((string)($_GET['id'] ?? ''));
    if (($reqPage === 'notice' || $reqPage === 'notice_img') && $reqNoticeId !== '') {
        $ltrCacheFile = sys_get_temp_dir() . '/trust_letter_og_' . md5(__DIR__) . '.json';
        $letters = null;
        if (file_exists($ltrCacheFile) && (time() - filemtime($ltrCacheFile) < 60) && !isset($_GET['refresh_seo']) && !isset($_GET['v'])) {
            $letters = json_decode(@file_get_contents($ltrCacheFile), true);
        }
        if (!is_array($letters)) {
            $ltrRaw = null;
            $gdUrl = trim((string)($cfg['storageConfig']['gdriveScriptUrl'] ?? ''));
            $gdFolder = trim((string)($cfg['storageConfig']['gdriveFolderId'] ?? ''));
            if ($gdUrl !== '' && function_exists('curl_init')) {
                $payload = json_encode([
                    'action' => 'dbRequest',
                    'collection' => 'letter_editor',
                    'docId' => 'main',
                    'method' => 'GET',
                    'rootFolderId' => $gdFolder
                ]);
                $ch = curl_init($gdUrl);
                curl_setopt($ch, CURLOPT_POST, true);
                curl_setopt($ch, CURLOPT_POSTFIELDS, $payload);
                curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
                curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
                curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
                curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 3);
                curl_setopt($ch, CURLOPT_TIMEOUT, 4);
                curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
                $ltrRaw = curl_exec($ch);
                curl_close($ch);
            }
            if (!$ltrRaw && $origin) {
                $ltrApiUrl = $origin . '/api.php/letter_editor/main?t=' . time();
                if (function_exists('curl_init')) {
                    $ch = curl_init($ltrApiUrl);
                    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
                    curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
                    curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 2);
                    curl_setopt($ch, CURLOPT_TIMEOUT, 3);
                    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
                    $ltrRaw = curl_exec($ch);
                    curl_close($ch);
                }
            }
            if ($ltrRaw) {
                $ltrDoc = json_decode($ltrRaw, true);
                $ltrStr = $ltrDoc['fields']['data']['stringValue'] ?? (is_string($ltrDoc['data'] ?? null) ? $ltrDoc['data'] : null);
                $ltrParsed = is_string($ltrStr) ? json_decode($ltrStr, true) : $ltrDoc;
                if (is_array($ltrParsed['letters'] ?? null)) {
                    $letters = $ltrParsed['letters'];
                    @file_put_contents($ltrCacheFile, json_encode($letters));
                }
            }
        }
        if (is_array($letters)) {
            foreach ($letters as $ltr) {
                if (($ltr['id'] ?? '') === $reqNoticeId) {
                    $waHeader = trim((string)($ltr['waHeaderUrl'] ?? ''));
                    $lBanner = $waHeader !== '' ? $waHeader : trim((string)($ltr['letterheadUrl'] ?? ''));

                    // If WhatsApp crawler requests ?page=notice_img&id=..., serve base64 image as real binary image!
                    if ($reqPage === 'notice_img') {
                        if (preg_match('#^data:(image/[a-zA-Z0-9.+-]+);base64,(.+)$#s', $lBanner, $dm)) {
                            $bin = base64_decode($dm[2]);
                            if ($bin !== false) {
                                header('Content-Type: ' . $dm[1]);
                                header('Cache-Control: public, max-age=3600');
                                header('Content-Length: ' . strlen($bin));
                                echo $bin;
                                exit;
                            }
                        }
                        http_response_code(404);
                        exit;
                    }

                    $lSub = trim((string)($ltr['subject'] ?? $ltr['title'] ?? 'Community Notice'));
                    $rawBodyHtml = str_replace(['</p>', '<br>', '<br/>', '<br />', '</li>'], ' ', (string)($ltr['bodyHtml'] ?? ''));
                    $lBodyPlain = trim(preg_replace('/\s+/u', ' ', html_entity_decode(strip_tags($rawBodyHtml), ENT_QUOTES | ENT_HTML5, 'UTF-8')));
                    $ogTitle = $lSub;
                    $title = $ogTitle;
                    $ogDesc = $lBodyPlain !== '' ? mb_substr($lBodyPlain, 0, 220, 'UTF-8') : 'Tap to read official community notice.';
                    $desc = $ogDesc;
                    if ($origin) {
                        $canonical = $origin . '/?page=notice&id=' . rawurlencode($reqNoticeId);
                    }
                    if ($lBanner !== '') {
                        if (preg_match('#^data:image/#i', $lBanner) && $origin) {
                            $logoUrl = $origin . '/?page=notice_img&id=' . rawurlencode($reqNoticeId);
                            $isNewspaperShare = true;
                        } elseif (preg_match('#^https?://#i', $lBanner)) {
                            if (preg_match('#(?:id=|/d/)([a-zA-Z0-9_-]{15,})#', $lBanner, $gm) && stripos($lBanner, 'google') !== false) {
                                $logoUrl = 'https://lh3.googleusercontent.com/d/' . $gm[1] . '=s1600';
                            } else {
                                $logoUrl = $lBanner;
                            }
                            $isNewspaperShare = true;
                        } elseif ($origin) {
                            // Relative Hostinger upload path (e.g. /uploads/Media_Library/...)
                            $logoUrl = $origin . '/' . ltrim($lBanner, '/');
                            $isNewspaperShare = true;
                        }
                    }
                    break;
                }
            }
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
        $html = $replaceMeta($html, 'property', 'og:image:alt', $isNewspaperShare ? $ogTitle : (($orgName ?: 'Site') . ' Logo'));
        if ($isNewspaperShare) {
            $html = $replaceMeta($html, 'property', 'og:type', 'article');
            $html = $replaceMeta($html, 'property', 'og:image:type', 'image/jpeg');
            $html = $replaceMeta($html, 'property', 'og:image:width', '1200');
            $html = $replaceMeta($html, 'property', 'og:image:height', '630');
            $html = $replaceMeta($html, 'name', 'twitter:card', 'summary_large_image');
        }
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
