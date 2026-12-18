<?php

/*
 * Fork: Launcher homepage item.
 *
 * A greeting and a grid of the user's apps (their tabs), grouped by category, with live status
 * dots from Organizr's tab pings. The grid is built in the browser by js/fork/homepage-launcher.js
 * from the tab list Organizr already sends each user, so it only ever shows tabs that user can open.
 */
trait LauncherHomepageItem
{
	public function launcherSettingsArray($infoOnly = false)
	{
		$homepageInformation = [
			'name' => 'Launcher',
			'enabled' => true,
			'image' => 'plugins/images/organizr/logo-no-border.png',
			'category' => 'Links',
			'settingsArray' => __FUNCTION__
		];
		if ($infoOnly) {
			return $homepageInformation;
		}
		$homepageSettings = [
			'settings' => [
				'Enable' => [
					$this->settingsOption('html', null, ['override' => 12, 'label' => 'About', 'html' => '<p lang="en">Shows a greeting and every tab the user can open as a grid of app tiles, grouped by category. Tiles show each app\'s status when Ping is turned on for its tab.</p>']),
					$this->settingsOption('enable', 'homepageLauncherEnabled'),
					$this->settingsOption('auth', 'homepageLauncherAuth'),
				],
				'Options' => [
					$this->settingsOption('switch', 'homepageLauncherGreeting', ['label' => 'Show Greeting', 'help' => 'Good morning/afternoon/evening with the user\'s name and today\'s date above the tiles.']),
					$this->settingsOption('switch', 'homepageLauncherGroups', ['label' => 'Group by Category', 'help' => 'Show a heading per tab category. Off shows one grid of all apps.']),
				],
			]
		];
		return array_merge($homepageInformation, $homepageSettings);
	}

	public function launcherHomepagePermissions($key = null)
	{
		$permissions = [
			'main' => [
				'enabled' => [
					'homepageLauncherEnabled'
				],
				'auth' => [
					'homepageLauncherAuth'
				]
			]
		];
		return $this->homepageCheckKeyPermissions($key, $permissions);
	}

	public function homepageOrderLauncher()
	{
		if ($this->homepageItemPermissions($this->launcherHomepagePermissions('main'))) {
			return '
				<div id="' . __FUNCTION__ . '" class="fork-launcher-host" data-greeting="' . ($this->config['homepageLauncherGreeting'] ? '1' : '0') . '" data-groups="' . ($this->config['homepageLauncherGroups'] ? '1' : '0') . '"></div>
				<script>
					if (window.forkLauncher) { forkLauncher.render(document.getElementById("' . __FUNCTION__ . '")); }
				</script>
				';
		}
	}
}
