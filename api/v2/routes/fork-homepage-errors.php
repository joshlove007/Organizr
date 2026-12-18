<?php
/*
 * Fork: keep homepage item error details for admins.
 *
 * When a homepage item can't reach its app, the API answers with the underlying error, e.g.
 * "cURL error 7: Failed to connect to 192.168.1.20:8080", and an uncaught exception comes back
 * as Slim's error output with the exception details. Some items (UniFi, Pi-hole) even send the
 * error with HTTP 200 and result "error". Any user who can see the widget gets that, including
 * internal addresses. Admins still get the full response; everyone else gets a generic one.
 * Exceptions are still logged by Slim's error middleware. Only GET requests to /homepage/... are
 * touched, and the donation popup's deliberate error page is left alone.
 */
$app->add(function ($request, $handler) {
	$response = $handler->handle($request);
	if (strtoupper($request->getMethod()) !== 'GET') {
		return $response;
	}
	// Match the route the way Slim does: decoded path, relative to the API base path
	$path = rawurldecode($request->getUri()->getPath());
	$base = getBasePath();
	if ($base !== '' && stripos($path, $base) === 0) {
		$path = substr($path, strlen($base));
	}
	if (!preg_match('#^/homepage/#i', $path) || preg_match('#^/homepage/donate/error/?$#i', $path)) {
		return $response;
	}
	$failed = $response->getStatusCode() >= 400;
	if (!$failed) {
		// Cheap text check first so successful payloads aren't decoded on every poll, then make
		// sure it's the top-level result (widget data can contain its own "result" keys)
		$text = (string)$response->getBody();
		if (preg_match('/"result"\s*:\s*"error"/', $text) === 1) {
			$decoded = json_decode($text, true);
			$failed = is_array($decoded) && (($decoded['response']['result'] ?? null) === 'error');
		}
	}
	if (!$failed) {
		return $response;
	}
	// What a failure says depends on who asked, so no cache may store or share it
	$response = $response->withHeader('Cache-Control', 'no-store, private')->withHeader('Vary', 'Cookie, Token');
	try {
		$isAdmin = (new Organizr())->qualifyRequest(1);
	} catch (\Throwable $e) {
		$isAdmin = false;
	}
	if ($isAdmin) {
		return $response;
	}
	$body = json_decode((string)$response->getBody(), true);
	if (!is_array($body) || !isset($body['response']) || !is_array($body['response'])) {
		// Not an Organizr response (e.g. Slim's exception output): replace it entirely
		$body = ['response' => ['result' => 'error']];
	}
	$body['response']['message'] = 'This item could not be loaded right now';
	$body['response']['data'] = null;
	return $response
		->withBody((new \Slim\Psr7\Factory\StreamFactory())->createStream(jsonE($body)))
		->withHeader('Content-Type', 'application/json;charset=UTF-8');
});
