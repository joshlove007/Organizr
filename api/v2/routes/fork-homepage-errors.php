<?php
/*
 * Fork: keep homepage item error details for admins.
 *
 * When a homepage item can't reach its app, the API answers with the underlying error, e.g.
 * "cURL error 7: Failed to connect to 192.168.1.20:8080", and an uncaught exception comes back
 * as Slim's error page with the exception details. Any user who can see the widget gets that,
 * including internal addresses. Admins still get the full response; everyone else gets a generic
 * one. Exceptions are still logged by Slim's error middleware. Only failed GET requests to
 * /homepage/... are touched.
 */
$app->add(function ($request, $handler) {
	$response = $handler->handle($request);
	if ($response->getStatusCode() < 400 || strtoupper($request->getMethod()) !== 'GET') {
		return $response;
	}
	// Match the route the way Slim does: decoded path, relative to the API base path
	$path = rawurldecode($request->getUri()->getPath());
	$base = getBasePath();
	if ($base !== '' && stripos($path, $base) === 0) {
		$path = substr($path, strlen($base));
	}
	if (!preg_match('#^/homepage/#i', $path)) {
		return $response;
	}
	$Organizr = new Organizr();
	if ($Organizr->qualifyRequest(1)) {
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
