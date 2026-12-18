/*
 * Fork: loads System Settings > Sign-in (api/pages/settings-settings-signin.php).
 * Same pattern as Organizr's buildSettingsMain(); changeAuth() shows the fields for the
 * chosen password backend.
 */
function buildSignIn() {
	organizrAPI2('GET', 'api/v2/settings/signin')
		.success(function (data) {
			try {
				var response = data.response;
				$('#signin-form').html(buildFormGroup(response.data));
				changeAuth();
			} catch (e) {
				organizrCatchError(e, data);
			}
		})
		.fail(function (xhr) {
			OrganizrApiError(xhr);
		});
}
