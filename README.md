<div align="center">

# 🔨 AA Blueprint Forge

**A blueprint catalog and copy order system for [Alliance Auth](https://gitlab.com/allianceauth/allianceauth).**
Offer your Blueprint Originals and Copies to your alliance, and let members order them with a shopping cart.

[![Release](https://img.shields.io/pypi/v/aa-blueprint-forge?label=release)](https://pypi.org/project/aa-blueprint-forge/)
[![Python](https://img.shields.io/pypi/pyversions/aa-blueprint-forge)](https://pypi.org/project/aa-blueprint-forge/)
[![Django](https://img.shields.io/pypi/frameworkversions/django/aa-blueprint-forge.svg?label=django)](https://pypi.org/project/aa-blueprint-forge/)
[![License](https://img.shields.io/github/license/geuthur/aa-blueprint-forge)](LICENSE)
<br>
[![Checks](https://github.com/Geuthur/aa-blueprint-forge/actions/workflows/autotester.yml/badge.svg)](https://github.com/Geuthur/aa-blueprint-forge/actions/workflows/autotester.yml)
[![codecov](https://codecov.io/gh/Geuthur/aa-blueprint-forge/graph/badge.svg)](https://codecov.io/gh/Geuthur/aa-blueprint-forge)
[![pre-commit.ci status](https://results.pre-commit.ci/badge/github/Geuthur/aa-blueprint-forge/master.svg)](https://results.pre-commit.ci/latest/github/Geuthur/aa-blueprint-forge/master)
[![Translation status](https://weblate.geuthur.de/widget/allianceauth/aa-blueprint-forge/svg-badge.svg)](https://weblate.geuthur.de/engage/allianceauth/)

[Features](#-features) · [Screenshots](#-screenshots) · [Installation](#-installation) · [Permissions](#-permissions) · [Settings](#%EF%B8%8F-settings) · [Updating](#-updating) · [Translations](#-translations)

![Overview](https://raw.githubusercontent.com/geuthur/aa-blueprint-forge/master/docs/images/overview.png)

</div>

______________________________________________________________________

## ✨ Features

|     | Area               | What you get                                                                                                                                                      |
| :-: | :----------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 📚  | **Catalog**        | Browse the public blueprints of characters and corporations, search them globally and filter by type (BPO / BPC), group and location                              |
| 🛒  | **Orders**         | Put blueprints of several shops into one cart, set runs and copies per item and add a note. Orders go through Pending, Accepted, Delivered, Declined or Cancelled |
| 🧰  | **My Blueprints**  | Your own and your corporation's blueprints with ME, TE, runs and location, with summary cards for BPOs and BPCs                                                   |
| 🏪  | **Shops**          | Per character and corporation: public or private, offer all blueprints, only BPOs or only BPCs, optionally only selected BPOs                                     |
| 🔔  | **Notifications**  | New orders and status changes reach the shop owner, the buyer and the configured groups, with a link to the order                                                 |
| 🛡️  | **Administration** | All shops and their blueprints, global notification groups and manual update tasks (for users with `full_access`)                                                 |

**Everywhere**

- 🔄 ESI sync of blueprints and locations, with update status and manual refresh in the settings
- 🔗 Characters and corporations can also be added through CharLink when it is installed
- 🔕 Per-user setting to disable all notifications
- 🌍 Translated into several languages via Weblate

## 📸 Screenshots

<table>
  <tr>
    <td align="center"><img src="https://raw.githubusercontent.com/geuthur/aa-blueprint-forge/master/docs/images/blueprints.png" alt="Blueprints" width="400"><br><b>Blueprints</b></td>
    <td align="center"><img src="https://raw.githubusercontent.com/geuthur/aa-blueprint-forge/master/docs/images/orders.png" alt="Orders" width="400"><br><b>Orders</b></td>
  </tr>
  <tr>
    <td align="center"><img src="https://raw.githubusercontent.com/geuthur/aa-blueprint-forge/master/docs/images/superuser.png" alt="Administration" width="400"><br><b>Administration</b></td>
    <td align="center"><img src="https://raw.githubusercontent.com/geuthur/aa-blueprint-forge/master/docs/images/discord.png" alt="Discord notification" width="400"><br><b>Discord notification</b></td>
  </tr>
</table>

## 📦 Installation

> [!IMPORTANT]
> **Requirements:** Alliance Auth **5.5** or newer, Python 3.12 to 3.14.
> AA Blueprint Forge uses [django-eveonline-sde](https://pypi.org/project/django-eveonline-sde/) for EVE static data; it is installed automatically.

### 1. Install the package

Activate the virtual environment of your Alliance Auth, then:

```shell
pip install aa-blueprint-forge
```

### 2. Add the apps to `local.py`

```python
INSTALLED_APPS += [
    "eve_sde",  # skip if already installed
    "bpforge",
]

# Required by eve_sde, skip if already present
INSTALLED_APPS = ["modeltranslation"] + INSTALLED_APPS
```

### 3. Add the scheduled task to `local.py`

```python
if "bpforge" in INSTALLED_APPS:
    CELERYBEAT_SCHEDULE["AA Blueprint Forge :: Update Blueprints"] = {
        "task": "bpforge.tasks.update_all_blueprints",
        "schedule": 600,  # every 10 minutes
    }

# Skip if you already have it
if "eve_sde" in INSTALLED_APPS:
    CELERYBEAT_SCHEDULE["EVE SDE :: Check for SDE Updates"] = {
        "task": "eve_sde.tasks.check_for_sde_updates",
        "schedule": crontab(minute="0", hour="12"),  # daily 12:00 UTC
    }
```

### 4. Migrate, load the SDE and collect static files

```shell
python manage.py migrate eve_sde   # skip if already migrated
python manage.py migrate bpforge
python manage.py esde_load_sde   # once, skip if already loaded
python manage.py collectstatic --noinput
```

### 5. Restart Alliance Auth

Restart your supervisor services (or containers) so the workers pick up the new tasks.

### 6. Give permissions and add characters

Give your members `bpforge.basic_access` (see [Permissions](#-permissions)), then each user adds their characters with **Add Character** and, for a corporation shop, **Add Corporation** in the app menu.

> [!NOTE]
> Discord messages need a Discord account linked to the user and one of
> [allianceauth-discordbot](https://github.com/Solar-Helix-Independent-Transport/allianceauth-discordbot) or
> [discordproxy](https://pypi.org/project/discordproxy/). Without them, users only get the Alliance Auth notification.

<details>
<summary><b>Optional: own log file</b></summary>

Make sure Alliance Auth can write to the `log` folder.

```python
LOGGING["handlers"]["bpforge_file"] = {
    "level": "INFO",
    "class": "logging.handlers.RotatingFileHandler",
    "filename": os.path.join(BASE_DIR, "log/bpforge.log"),
    "formatter": "verbose",
    "maxBytes": 1024 * 1024 * 5,
    "backupCount": 5,
}
LOGGING["loggers"]["extensions.bpforge"] = {
    "handlers": ["bpforge_file"],
    "level": "DEBUG",
}
```

</details>

## 🔐 Permissions

> [!NOTE]
> `basic_access` is always needed to use the app; `manage_access` and `full_access` do not include it.

| Permission      | Who should get it    | Grants                                                                                            |
| :-------------- | :------------------- | :------------------------------------------------------------------------------------------------ |
| `basic_access`  | All members          | Use the app: browse the catalog, order, add their own characters and corporations, run their shop |
| `manage_access` | Corporation managers | Manage the orders of their own corporation (the Manage tab in Orders)                             |
| `full_access`   | Admins               | See and manage all shops and orders, open the Administration page                                 |

## ⚙️ Settings

All settings are optional and go into `local.py`.

| Setting                    | Default                                | Description                                                           |
| :------------------------- | :------------------------------------- | :-------------------------------------------------------------------- |
| `BPFORGE_APP_NAME`         | `"Blueprint Forge"`                    | Name of the app in the menu                                           |
| `BPFORGE_TASKS_TIME_LIMIT` | `1200`                                 | Time in seconds after which a task times out                          |
| `BPFORGE_BULK_BATCH_SIZE`  | `500`                                  | Database rows per batch when blueprints are saved                     |
| `BPFORGE_STALE_TYPES`      | `{"blueprints": 60, "locations": 720}` | Minutes after which a section counts as outdated and is fetched again |

## 🔄 Updating

```shell
pip install -U aa-blueprint-forge
python manage.py migrate bpforge
python manage.py collectstatic --noinput
```

Then restart Alliance Auth. Check the [CHANGELOG](CHANGELOG.md) for breaking changes first.

## 🌍 Translations

[![Translations](https://weblate.geuthur.de/widget/allianceauth/aa-blueprint-forge/multi-auto.svg)](https://weblate.geuthur.de/engage/allianceauth/)

Help translate AA Blueprint Forge into your language on [Weblate](https://weblate.geuthur.de/engage/allianceauth/).

## 🤝 Contributing

Bug reports and ideas are welcome in the [issues](https://github.com/Geuthur/aa-blueprint-forge/issues). Before a pull request, please read the [contribution guidelines](CONTRIBUTING.md).

If you like the app, you can support it here:

[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/W7W810Q5J4)
