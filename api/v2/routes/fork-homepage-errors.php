<?php
/*
 * Fork: keep homepage item error details for admins.
 *
 * When a homepage item can't reach its app, the API answers with the underlying error, e.g.
 * "cURL error 7: Failed to connect to 192.168.1.20:8080". Any user who can see the widget gets
 * that, including internal addresses. Admins still get the full message (and it is always in the
 * Organizr log); everyone else gets a generic one. Only failed GET requests under /homepage/ are
 * touched.
 */
$app->add(function ($request, $handler) {
	$response = $handler->handle($request);
	if ($response->getStatusCode() < 400
		|| strtoupper($request->getMethod()) !== 'GET'
		|| stripos($request->getUri()->getPath(), '/homepage/') === false) {
		return $response;
	}
	$Organizr = new Organizr();
	if ($Organizr->qualifyRequest(1)) {
		return $response;
	}
	$body = json_decode((string)$response->getBody(), true);
	if (!is_array($body) || !isset($body['response']) || !is_array($body['response'])) {
		return $response;
	}
	$body['response']['message'] = 'This item could not be loaded right now';
	$body['response']['data'] = null;
	return $response->withBody((new \Slim\Psr7\Factory\StreamFactory())->createStream(jsonE($body)));
});
