/// <reference path="../pb_data/types.d.ts" />
//
// ERZEUGT von tools/snapshot-ajna-schema.mjs — NICHT von Hand ändern.
// Quelle: Ajna-Instanz http://127.0.0.1:8099, Abzug vom 2026-12-29, Ajna-Repo @ 3629a68
//
// Ajnas Schema in einem Schritt, für den Eigenbetrieb von HeimatRadar. Macht
// eine FRISCHE Instanz aus dem Leeren lauffähig; auf einer bestehenden ergänzt
// es fehlende Collections und Felder (importCollections mit
// deleteMissing = false — Datensätze bleiben unberührt).
//
// Collections: agent_manifests, agent_settings, chat_inbox, effective_permissions, friendships, groups, object_permissions, objects, players, public_settings, quest_confirmations, quest_proofs, settings, users
//
// Neu abziehen, wenn Ajna sein Schema ändert: node tools/snapshot-ajna-schema.mjs

migrate((app) => {
  const collections = [
    {
      "id": "_pb_users_auth_",
      "listRule": "id = @request.auth.id",
      "viewRule": "id = @request.auth.id",
      "createRule": "",
      "updateRule": "id = @request.auth.id",
      "deleteRule": "id = @request.auth.id",
      "name": "users",
      "type": "auth",
      "fields": [
        {
          "autogeneratePattern": "[a-z0-9]{15}",
          "help": "",
          "hidden": false,
          "id": "text3208210256",
          "max": 15,
          "min": 15,
          "name": "id",
          "pattern": "^[a-z0-9]+$",
          "presentable": false,
          "primaryKey": true,
          "required": true,
          "system": true,
          "type": "text"
        },
        {
          "cost": 0,
          "help": "",
          "hidden": true,
          "id": "password901924565",
          "max": 0,
          "min": 8,
          "name": "password",
          "pattern": "",
          "presentable": false,
          "required": true,
          "system": true,
          "type": "password"
        },
        {
          "autogeneratePattern": "[a-zA-Z0-9]{50}",
          "help": "",
          "hidden": true,
          "id": "text2504183744",
          "max": 60,
          "min": 30,
          "name": "tokenKey",
          "pattern": "",
          "presentable": false,
          "primaryKey": false,
          "required": true,
          "system": true,
          "type": "text"
        },
        {
          "exceptDomains": [],
          "help": "",
          "hidden": false,
          "id": "email3885137012",
          "name": "email",
          "onlyDomains": [],
          "presentable": false,
          "required": false,
          "system": true,
          "type": "email"
        },
        {
          "help": "",
          "hidden": false,
          "id": "bool1547992806",
          "name": "emailVisibility",
          "presentable": false,
          "required": false,
          "system": true,
          "type": "bool"
        },
        {
          "help": "",
          "hidden": false,
          "id": "bool256245529",
          "name": "verified",
          "presentable": false,
          "required": false,
          "system": true,
          "type": "bool"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text1579384326",
          "max": 255,
          "min": 0,
          "name": "name",
          "pattern": "",
          "presentable": false,
          "primaryKey": false,
          "required": true,
          "system": false,
          "type": "text"
        },
        {
          "help": "",
          "hidden": false,
          "id": "file376926767",
          "maxSelect": 1,
          "maxSize": 0,
          "mimeTypes": [
            "image/jpeg",
            "image/png",
            "image/svg+xml",
            "image/gif",
            "image/webp"
          ],
          "name": "avatar",
          "presentable": false,
          "protected": false,
          "required": false,
          "system": false,
          "thumbs": [],
          "type": "file"
        },
        {
          "help": "",
          "hidden": false,
          "id": "json4179550169",
          "maxSize": 0,
          "name": "default_permissions",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "json"
        },
        {
          "hidden": false,
          "id": "autodate2990389176",
          "name": "created",
          "onCreate": true,
          "onUpdate": false,
          "presentable": false,
          "system": false,
          "type": "autodate"
        },
        {
          "hidden": false,
          "id": "autodate3332085495",
          "name": "updated",
          "onCreate": true,
          "onUpdate": true,
          "presentable": false,
          "system": false,
          "type": "autodate"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text_users_telefon",
          "max": 25,
          "min": 0,
          "name": "telefon",
          "pattern": "",
          "presentable": false,
          "primaryKey": false,
          "required": false,
          "system": false,
          "type": "text"
        },
        {
          "help": "",
          "hidden": false,
          "id": "json_users_app_data",
          "maxSize": 0,
          "name": "app_data",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "json"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text_users_username",
          "max": 32,
          "min": 0,
          "name": "username",
          "pattern": "^[a-z0-9][a-z0-9_-]{1,31}$",
          "presentable": false,
          "primaryKey": false,
          "required": false,
          "system": false,
          "type": "text"
        },
        {
          "help": "",
          "hidden": false,
          "id": "bool_users_agent_seal",
          "name": "agent_seal",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "bool"
        },
        {
          "help": "",
          "hidden": false,
          "id": "number_users_karma_points",
          "max": null,
          "min": 0,
          "name": "karma_points",
          "onlyInt": true,
          "presentable": false,
          "required": false,
          "system": false,
          "type": "number"
        },
        {
          "help": "",
          "hidden": false,
          "id": "bool_users_guest",
          "name": "guest",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "bool"
        }
      ],
      "indexes": [
        "CREATE UNIQUE INDEX `idx_tokenKey__pb_users_auth_` ON `users` (`tokenKey`)",
        "CREATE UNIQUE INDEX `idx_email__pb_users_auth_` ON `users` (`email`) WHERE `email` != ''",
        "CREATE UNIQUE INDEX `idx_3SaF9RhB5p` ON `users` (`name`)",
        "CREATE UNIQUE INDEX `idx_users_username` ON `users` (`username` COLLATE NOCASE) WHERE `username` != ''"
      ],
      "created": "2026-02-18 10:51:21.513Z",
      "updated": "2026-09-18 07:23:13.816Z",
      "system": false,
      "authRule": "",
      "manageRule": null,
      "authAlert": {
        "enabled": true,
        "emailTemplate": {
          "subject": "Login from a new location",
          "body": "<p>Hello,</p>\n<p>We noticed a login to your {APP_NAME} account from a new location:</p>\n<p><em>{ALERT_INFO}</em></p>\n<p><strong>If this wasn't you, you should immediately change your {APP_NAME} account password to revoke access from all other locations.</strong></p>\n<p>If this was you, you may disregard this email.</p>\n<p>\n  Thanks,<br/>\n  {APP_NAME} team\n</p>"
        }
      },
      "oauth2": {
        "providers": [],
        "mappedFields": {
          "id": "",
          "name": "name",
          "username": "",
          "avatarURL": "avatar"
        },
        "enabled": false
      },
      "passwordAuth": {
        "enabled": true,
        "identityFields": [
          "email",
          "username"
        ]
      },
      "mfa": {
        "enabled": false,
        "duration": 1800,
        "rule": ""
      },
      "otp": {
        "enabled": false,
        "duration": 180,
        "length": 8,
        "emailTemplate": {
          "subject": "OTP for {APP_NAME}",
          "body": "<p>Hello,</p>\n<p>Your one-time password is: <strong>{OTP}</strong></p>\n<p><i>If you didn't ask for the one-time password, you can ignore this email.</i></p>\n<p>\n  Thanks,<br/>\n  {APP_NAME} team\n</p>"
        }
      },
      "authToken": {
        "duration": 604800
      },
      "passwordResetToken": {
        "duration": 1800
      },
      "emailChangeToken": {
        "duration": 1800
      },
      "verificationToken": {
        "duration": 259200
      },
      "fileToken": {
        "duration": 180
      },
      "verificationTemplate": {
        "subject": "Verify your {APP_NAME} email",
        "body": "<p>Hello,</p>\n<p>Thank you for joining us at {APP_NAME}.</p>\n<p>Click on the button below to verify your email address.</p>\n<p>\n  <a class=\"btn\" href=\"{APP_URL}/_/#/auth/confirm-verification/{TOKEN}\" target=\"_blank\" rel=\"noopener\">Verify</a>\n</p>\n<p>\n  Thanks,<br/>\n  {APP_NAME} team\n</p>"
      },
      "resetPasswordTemplate": {
        "subject": "Reset your {APP_NAME} password",
        "body": "<p>Hello,</p>\n<p>Click on the button below to reset your password.</p>\n<p>\n  <a class=\"btn\" href=\"{APP_URL}/_/#/auth/confirm-password-reset/{TOKEN}\" target=\"_blank\" rel=\"noopener\">Reset password</a>\n</p>\n<p><i>If you didn't ask to reset your password, you can ignore this email.</i></p>\n<p>\n  Thanks,<br/>\n  {APP_NAME} team\n</p>"
      },
      "confirmEmailChangeTemplate": {
        "subject": "Confirm your {APP_NAME} new email address",
        "body": "<p>Hello,</p>\n<p>Click on the button below to confirm your new email address.</p>\n<p>\n  <a class=\"btn\" href=\"{APP_URL}/_/#/auth/confirm-email-change/{TOKEN}\" target=\"_blank\" rel=\"noopener\">Confirm new email</a>\n</p>\n<p><i>If you didn't ask to change your email address, you can ignore this email.</i></p>\n<p>\n  Thanks,<br/>\n  {APP_NAME} team\n</p>"
      }
    },
    {
      "id": "pbc_592032537",
      "listRule": "owner = @request.auth.id || (@collection.effective_permissions.object ?= id && @collection.effective_permissions.user ?= @request.auth.id && @collection.effective_permissions.rights ?~ \"view\") || ((@request.auth.id != \"\" && view_auth = true) || (@request.auth.id = \"\" && view_anon = true))",
      "viewRule": "owner = @request.auth.id || (@collection.effective_permissions.object ?= id && @collection.effective_permissions.user ?= @request.auth.id && @collection.effective_permissions.rights ?~ \"view\") || ((@request.auth.id != \"\" && view_auth = true) || (@request.auth.id = \"\" && view_anon = true))",
      "createRule": "@request.auth.id != \"\"",
      "updateRule": "owner = @request.auth.id || (@collection.effective_permissions.object ?= id && @collection.effective_permissions.user ?= @request.auth.id && @collection.effective_permissions.rights ?~ \"edit\") || (@collection.effective_permissions.object ?= id && @collection.effective_permissions.user ?= @request.auth.id && @collection.effective_permissions.rights ?~ \"move\")",
      "deleteRule": "@request.auth.id = owner.id || (@collection.effective_permissions.object ?= id && @collection.effective_permissions.user ?= @request.auth.id && @collection.effective_permissions.rights ?~ \"owner\")",
      "name": "objects",
      "type": "base",
      "fields": [
        {
          "autogeneratePattern": "[a-z0-9]{15}",
          "help": "",
          "hidden": false,
          "id": "text3208210256",
          "max": 15,
          "min": 15,
          "name": "id",
          "pattern": "^[a-z0-9]+$",
          "presentable": false,
          "primaryKey": true,
          "required": true,
          "system": true,
          "type": "text"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text1579384326",
          "max": 32,
          "min": 0,
          "name": "name",
          "pattern": "",
          "presentable": false,
          "primaryKey": false,
          "required": false,
          "system": false,
          "type": "text"
        },
        {
          "exceptDomains": [],
          "help": "",
          "hidden": false,
          "id": "url2251663417",
          "name": "model_url",
          "onlyDomains": [],
          "presentable": false,
          "required": false,
          "system": false,
          "type": "url"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text2363381545",
          "max": 0,
          "min": 0,
          "name": "type",
          "pattern": "",
          "presentable": false,
          "primaryKey": false,
          "required": false,
          "system": false,
          "type": "text"
        },
        {
          "help": "",
          "hidden": false,
          "id": "number2499937429",
          "max": null,
          "min": null,
          "name": "lat",
          "onlyInt": false,
          "presentable": false,
          "required": false,
          "system": false,
          "type": "number"
        },
        {
          "help": "",
          "hidden": false,
          "id": "number4142125153",
          "max": null,
          "min": null,
          "name": "lon",
          "onlyInt": false,
          "presentable": false,
          "required": false,
          "system": false,
          "type": "number"
        },
        {
          "help": "",
          "hidden": false,
          "id": "number3150619954",
          "max": null,
          "min": null,
          "name": "altitude",
          "onlyInt": false,
          "presentable": false,
          "required": false,
          "system": false,
          "type": "number"
        },
        {
          "help": "",
          "hidden": false,
          "id": "json696031473",
          "maxSize": 0,
          "name": "rotation",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "json"
        },
        {
          "help": "",
          "hidden": false,
          "id": "json3964020100",
          "maxSize": 0,
          "name": "scale",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "json"
        },
        {
          "help": "",
          "hidden": false,
          "id": "json2744374011",
          "maxSize": 0,
          "name": "state",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "json"
        },
        {
          "help": "",
          "hidden": false,
          "id": "bool3809084342",
          "name": "public_read",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "bool"
        },
        {
          "cascadeDelete": false,
          "collectionId": "_pb_users_auth_",
          "help": "",
          "hidden": false,
          "id": "relation3479234172",
          "maxSelect": 1,
          "minSelect": 0,
          "name": "owner",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "relation"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text2161687451",
          "max": 64,
          "min": 0,
          "name": "animation_state",
          "pattern": "",
          "presentable": false,
          "primaryKey": false,
          "required": false,
          "system": false,
          "type": "text"
        },
        {
          "help": "",
          "hidden": false,
          "id": "json88666607",
          "maxSize": 0,
          "name": "actions",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "json"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text_description0",
          "max": 2000,
          "min": 0,
          "name": "description",
          "pattern": "",
          "presentable": false,
          "primaryKey": false,
          "required": false,
          "system": false,
          "type": "text"
        },
        {
          "help": "",
          "hidden": false,
          "id": "json_appearance0",
          "maxSize": 0,
          "name": "appearance",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "json"
        },
        {
          "cascadeDelete": false,
          "collectionId": "_pb_users_auth_",
          "help": "",
          "hidden": false,
          "id": "relation_carried_by0",
          "maxSelect": 1,
          "minSelect": 0,
          "name": "carried_by",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "relation"
        },
        {
          "hidden": false,
          "id": "autodate2990389176",
          "name": "created",
          "onCreate": true,
          "onUpdate": false,
          "presentable": false,
          "system": false,
          "type": "autodate"
        },
        {
          "hidden": false,
          "id": "autodate3332085495",
          "name": "updated",
          "onCreate": true,
          "onUpdate": true,
          "presentable": false,
          "system": false,
          "type": "autodate"
        },
        {
          "help": "",
          "hidden": false,
          "id": "bool107248645",
          "name": "view_auth",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "bool"
        },
        {
          "help": "",
          "hidden": false,
          "id": "bool1447190075",
          "name": "view_anon",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "bool"
        },
        {
          "cascadeDelete": false,
          "collectionId": "pbc_592032537",
          "help": "",
          "hidden": false,
          "id": "relation1032740943",
          "maxSelect": 1,
          "minSelect": 0,
          "name": "parent",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "relation"
        },
        {
          "help": "",
          "hidden": false,
          "id": "json2346092776",
          "maxSize": 0,
          "name": "local",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "json"
        },
        {
          "help": "",
          "hidden": false,
          "id": "number45367233",
          "max": null,
          "min": null,
          "name": "heading",
          "onlyInt": false,
          "presentable": false,
          "required": false,
          "system": false,
          "type": "number"
        },
        {
          "help": "",
          "hidden": false,
          "id": "bool2296716645",
          "name": "acl_break",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "bool"
        },
        {
          "help": "",
          "hidden": false,
          "id": "json3349343259",
          "maxSize": 0,
          "name": "container",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "json"
        }
      ],
      "indexes": [
        "CREATE INDEX `idx_objects_parent` ON `objects` (`parent`)"
      ],
      "created": "2026-02-18 11:45:41.397Z",
      "updated": "2026-11-05 08:03:36.316Z",
      "system": false
    },
    {
      "id": "pbc_3072146508",
      "listRule": null,
      "viewRule": null,
      "createRule": null,
      "updateRule": "@request.auth.id = user.id",
      "deleteRule": null,
      "name": "players",
      "type": "base",
      "fields": [
        {
          "autogeneratePattern": "[a-z0-9]{15}",
          "help": "",
          "hidden": false,
          "id": "text3208210256",
          "max": 15,
          "min": 15,
          "name": "id",
          "pattern": "^[a-z0-9]+$",
          "presentable": false,
          "primaryKey": true,
          "required": true,
          "system": true,
          "type": "text"
        },
        {
          "cascadeDelete": false,
          "collectionId": "_pb_users_auth_",
          "help": "",
          "hidden": false,
          "id": "relation2375276105",
          "maxSelect": 1,
          "minSelect": 0,
          "name": "user",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "relation"
        },
        {
          "help": "",
          "hidden": false,
          "id": "number2499937429",
          "max": null,
          "min": null,
          "name": "lat",
          "onlyInt": false,
          "presentable": false,
          "required": false,
          "system": false,
          "type": "number"
        },
        {
          "help": "",
          "hidden": false,
          "id": "number4142125153",
          "max": null,
          "min": null,
          "name": "lon",
          "onlyInt": false,
          "presentable": false,
          "required": false,
          "system": false,
          "type": "number"
        },
        {
          "help": "",
          "hidden": false,
          "id": "number3150619954",
          "max": null,
          "min": null,
          "name": "altitude",
          "onlyInt": false,
          "presentable": false,
          "required": false,
          "system": false,
          "type": "number"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text1602912115",
          "max": 0,
          "min": 0,
          "name": "source",
          "pattern": "",
          "presentable": false,
          "primaryKey": false,
          "required": false,
          "system": false,
          "type": "text"
        },
        {
          "hidden": false,
          "id": "autodate2990389176",
          "name": "created",
          "onCreate": true,
          "onUpdate": false,
          "presentable": false,
          "system": false,
          "type": "autodate"
        },
        {
          "hidden": false,
          "id": "autodate3332085495",
          "name": "updated",
          "onCreate": true,
          "onUpdate": true,
          "presentable": false,
          "system": false,
          "type": "autodate"
        }
      ],
      "indexes": [],
      "created": "2026-02-18 11:45:41.404Z",
      "updated": "2026-02-18 11:45:41.404Z",
      "system": false
    },
    {
      "id": "pbc_3346940990",
      "listRule": "@request.auth.id != \"\"",
      "viewRule": "@request.auth.id != \"\"",
      "createRule": "@request.auth.id != \"\"",
      "updateRule": "owner = @request.auth.id",
      "deleteRule": "owner = @request.auth.id",
      "name": "groups",
      "type": "base",
      "fields": [
        {
          "autogeneratePattern": "[a-z0-9]{15}",
          "help": "",
          "hidden": false,
          "id": "text3208210256",
          "max": 15,
          "min": 15,
          "name": "id",
          "pattern": "^[a-z0-9]+$",
          "presentable": false,
          "primaryKey": true,
          "required": true,
          "system": true,
          "type": "text"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text1579384326",
          "max": 128,
          "min": 1,
          "name": "name",
          "pattern": "",
          "presentable": false,
          "primaryKey": false,
          "required": true,
          "system": false,
          "type": "text"
        },
        {
          "cascadeDelete": false,
          "collectionId": "_pb_users_auth_",
          "help": "",
          "hidden": false,
          "id": "relation3479234172",
          "maxSelect": 1,
          "minSelect": 0,
          "name": "owner",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "relation"
        },
        {
          "cascadeDelete": false,
          "collectionId": "_pb_users_auth_",
          "help": "",
          "hidden": false,
          "id": "relation1168167679",
          "maxSelect": 999,
          "minSelect": 0,
          "name": "members",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "relation"
        },
        {
          "cascadeDelete": false,
          "collectionId": "pbc_3346940990",
          "help": "",
          "hidden": false,
          "id": "relation2517741909",
          "maxSelect": 999,
          "minSelect": 0,
          "name": "subgroups",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "relation"
        },
        {
          "hidden": false,
          "id": "autodate2990389176",
          "name": "created",
          "onCreate": true,
          "onUpdate": false,
          "presentable": false,
          "system": false,
          "type": "autodate"
        },
        {
          "hidden": false,
          "id": "autodate3332085495",
          "name": "updated",
          "onCreate": true,
          "onUpdate": true,
          "presentable": false,
          "system": false,
          "type": "autodate"
        }
      ],
      "indexes": [],
      "created": "2026-05-22 08:45:12.641Z",
      "updated": "2026-05-22 08:46:32.765Z",
      "system": false
    },
    {
      "id": "pbc_2237939851",
      "listRule": "object.owner = @request.auth.id || (@collection.effective_permissions.object ?= object.id && @collection.effective_permissions.user ?= @request.auth.id && @collection.effective_permissions.rights ?~ \"owner\")",
      "viewRule": "object.owner = @request.auth.id || (@collection.effective_permissions.object ?= object.id && @collection.effective_permissions.user ?= @request.auth.id && @collection.effective_permissions.rights ?~ \"owner\")",
      "createRule": "object.owner = @request.auth.id || (@collection.effective_permissions.object ?= object.id && @collection.effective_permissions.user ?= @request.auth.id && @collection.effective_permissions.rights ?~ \"owner\")",
      "updateRule": "object.owner = @request.auth.id || (@collection.effective_permissions.object ?= object.id && @collection.effective_permissions.user ?= @request.auth.id && @collection.effective_permissions.rights ?~ \"owner\")",
      "deleteRule": "object.owner = @request.auth.id || (@collection.effective_permissions.object ?= object.id && @collection.effective_permissions.user ?= @request.auth.id && @collection.effective_permissions.rights ?~ \"owner\")",
      "name": "object_permissions",
      "type": "base",
      "fields": [
        {
          "autogeneratePattern": "[a-z0-9]{15}",
          "help": "",
          "hidden": false,
          "id": "text3208210256",
          "max": 15,
          "min": 15,
          "name": "id",
          "pattern": "^[a-z0-9]+$",
          "presentable": false,
          "primaryKey": true,
          "required": true,
          "system": true,
          "type": "text"
        },
        {
          "cascadeDelete": true,
          "collectionId": "pbc_592032537",
          "help": "",
          "hidden": false,
          "id": "relation2829954028",
          "maxSelect": 1,
          "minSelect": 0,
          "name": "object",
          "presentable": false,
          "required": true,
          "system": false,
          "type": "relation"
        },
        {
          "help": "",
          "hidden": false,
          "id": "select504681458",
          "maxSelect": 1,
          "name": "subject_type",
          "presentable": false,
          "required": true,
          "system": false,
          "type": "select",
          "values": [
            "user",
            "group",
            "authenticated",
            "anonymous",
            "everyone"
          ]
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text4224597626",
          "max": 0,
          "min": 0,
          "name": "subject",
          "pattern": "",
          "presentable": false,
          "primaryKey": false,
          "required": false,
          "system": false,
          "type": "text"
        },
        {
          "help": "",
          "hidden": false,
          "id": "select23122179",
          "maxSelect": 4,
          "name": "rights",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "select",
          "values": [
            "view",
            "edit",
            "move",
            "owner"
          ]
        },
        {
          "help": "",
          "hidden": false,
          "id": "json2638574667",
          "maxSize": 0,
          "name": "interact_actions",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "json"
        },
        {
          "hidden": false,
          "id": "autodate2990389176",
          "name": "created",
          "onCreate": true,
          "onUpdate": false,
          "presentable": false,
          "system": false,
          "type": "autodate"
        },
        {
          "hidden": false,
          "id": "autodate3332085495",
          "name": "updated",
          "onCreate": true,
          "onUpdate": true,
          "presentable": false,
          "system": false,
          "type": "autodate"
        }
      ],
      "indexes": [
        "CREATE UNIQUE INDEX `idx_object_perm_unique` ON `object_permissions` (\n  `object`,\n  `subject_type`,\n  `subject`\n)"
      ],
      "created": "2026-05-22 09:06:34.154Z",
      "updated": "2026-09-18 07:23:13.828Z",
      "system": false
    },
    {
      "id": "pbc_4105781894",
      "listRule": "user = @request.auth.id",
      "viewRule": "user = @request.auth.id",
      "createRule": "object.owner = @request.auth.id",
      "updateRule": "object.owner = @request.auth.id",
      "deleteRule": "object.owner = @request.auth.id",
      "name": "effective_permissions",
      "type": "base",
      "fields": [
        {
          "autogeneratePattern": "[a-z0-9]{15}",
          "help": "",
          "hidden": false,
          "id": "text3208210256",
          "max": 15,
          "min": 15,
          "name": "id",
          "pattern": "^[a-z0-9]+$",
          "presentable": false,
          "primaryKey": true,
          "required": true,
          "system": true,
          "type": "text"
        },
        {
          "cascadeDelete": true,
          "collectionId": "_pb_users_auth_",
          "help": "",
          "hidden": false,
          "id": "relation2375276105",
          "maxSelect": 1,
          "minSelect": 0,
          "name": "user",
          "presentable": false,
          "required": true,
          "system": false,
          "type": "relation"
        },
        {
          "cascadeDelete": true,
          "collectionId": "pbc_592032537",
          "help": "",
          "hidden": false,
          "id": "relation2829954028",
          "maxSelect": 1,
          "minSelect": 0,
          "name": "object",
          "presentable": false,
          "required": true,
          "system": false,
          "type": "relation"
        },
        {
          "help": "",
          "hidden": false,
          "id": "select23122179",
          "maxSelect": 4,
          "name": "rights",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "select",
          "values": [
            "view",
            "edit",
            "move",
            "owner"
          ]
        },
        {
          "help": "",
          "hidden": false,
          "id": "json2638574667",
          "maxSize": 0,
          "name": "interact_actions",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "json"
        },
        {
          "hidden": false,
          "id": "autodate2990389176",
          "name": "created",
          "onCreate": true,
          "onUpdate": false,
          "presentable": false,
          "system": false,
          "type": "autodate"
        },
        {
          "hidden": false,
          "id": "autodate3332085495",
          "name": "updated",
          "onCreate": true,
          "onUpdate": true,
          "presentable": false,
          "system": false,
          "type": "autodate"
        }
      ],
      "indexes": [
        "CREATE UNIQUE INDEX `idx_eff_perm_unique` ON `effective_permissions` (\n  `user`,\n  `object`\n)"
      ],
      "created": "2026-05-22 09:11:39.390Z",
      "updated": "2026-09-18 07:23:13.832Z",
      "system": false
    },
    {
      "id": "pbc_4100726565",
      "listRule": "@request.auth.id != \"\"",
      "viewRule": "@request.auth.id != \"\"",
      "createRule": "@request.auth.id != \"\" && owner = @request.auth.id",
      "updateRule": "owner = @request.auth.id",
      "deleteRule": "owner = @request.auth.id",
      "name": "agent_manifests",
      "type": "base",
      "fields": [
        {
          "autogeneratePattern": "[a-z0-9]{15}",
          "help": "",
          "hidden": false,
          "id": "text3208210256",
          "max": 15,
          "min": 15,
          "name": "id",
          "pattern": "^[a-z0-9]+$",
          "presentable": false,
          "primaryKey": true,
          "required": true,
          "system": true,
          "type": "text"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text1602912115",
          "max": 100,
          "min": 0,
          "name": "source",
          "pattern": "",
          "presentable": false,
          "primaryKey": false,
          "required": true,
          "system": false,
          "type": "text"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text4088972517",
          "max": 200,
          "min": 0,
          "name": "agent_name",
          "pattern": "",
          "presentable": false,
          "primaryKey": false,
          "required": true,
          "system": false,
          "type": "text"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text1843675174",
          "max": 1000,
          "min": 0,
          "name": "description",
          "pattern": "",
          "presentable": false,
          "primaryKey": false,
          "required": false,
          "system": false,
          "type": "text"
        },
        {
          "help": "",
          "hidden": false,
          "id": "json3867733328",
          "maxSize": 0,
          "name": "layers",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "json"
        },
        {
          "cascadeDelete": true,
          "collectionId": "_pb_users_auth_",
          "help": "",
          "hidden": false,
          "id": "relation3479234172",
          "maxSelect": 1,
          "minSelect": 0,
          "name": "owner",
          "presentable": false,
          "required": true,
          "system": false,
          "type": "relation"
        },
        {
          "hidden": false,
          "id": "autodate2990389176",
          "name": "created",
          "onCreate": true,
          "onUpdate": false,
          "presentable": false,
          "system": false,
          "type": "autodate"
        },
        {
          "hidden": false,
          "id": "autodate3332085495",
          "name": "updated",
          "onCreate": true,
          "onUpdate": true,
          "presentable": false,
          "system": false,
          "type": "autodate"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text_manifest_owner_handle",
          "max": 32,
          "min": 0,
          "name": "owner_handle",
          "pattern": "",
          "presentable": false,
          "primaryKey": false,
          "required": false,
          "system": false,
          "type": "text"
        },
        {
          "help": "",
          "hidden": false,
          "id": "bool_manifest_owner_sealed",
          "name": "owner_sealed",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "bool"
        },
        {
          "help": "",
          "hidden": false,
          "id": "json1096062578",
          "maxSize": 4000,
          "name": "delegates",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "json"
        },
        {
          "help": "",
          "hidden": false,
          "id": "number1353650401",
          "max": null,
          "min": null,
          "name": "render_budget",
          "onlyInt": false,
          "presentable": false,
          "required": false,
          "system": false,
          "type": "number"
        },
        {
          "help": "",
          "hidden": false,
          "id": "number4110792221",
          "max": null,
          "min": null,
          "name": "render_range_m",
          "onlyInt": false,
          "presentable": false,
          "required": false,
          "system": false,
          "type": "number"
        }
      ],
      "indexes": [
        "CREATE UNIQUE INDEX `idx_agent_manifests_source_owner` ON `agent_manifests` (`source`, `owner`)"
      ],
      "created": "2026-06-02 09:31:16.490Z",
      "updated": "2026-09-21 08:47:02.175Z",
      "system": false
    },
    {
      "id": "pbc_2936311797",
      "listRule": "@request.auth.id != \"\"",
      "viewRule": "@request.auth.id != \"\"",
      "createRule": null,
      "updateRule": null,
      "deleteRule": null,
      "name": "quest_confirmations",
      "type": "base",
      "fields": [
        {
          "autogeneratePattern": "[a-z0-9]{15}",
          "help": "",
          "hidden": false,
          "id": "text3208210256",
          "max": 15,
          "min": 15,
          "name": "id",
          "pattern": "^[a-z0-9]+$",
          "presentable": false,
          "primaryKey": true,
          "required": true,
          "system": true,
          "type": "text"
        },
        {
          "cascadeDelete": true,
          "collectionId": "pbc_592032537",
          "help": "",
          "hidden": false,
          "id": "relation3431870270",
          "maxSelect": 1,
          "minSelect": 0,
          "name": "call",
          "presentable": false,
          "required": true,
          "system": false,
          "type": "relation"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text3674561267",
          "max": 40,
          "min": 0,
          "name": "submission",
          "pattern": "",
          "presentable": false,
          "primaryKey": false,
          "required": true,
          "system": false,
          "type": "text"
        },
        {
          "cascadeDelete": true,
          "collectionId": "_pb_users_auth_",
          "help": "",
          "hidden": false,
          "id": "relation646728281",
          "maxSelect": 1,
          "minSelect": 0,
          "name": "voter",
          "presentable": false,
          "required": true,
          "system": false,
          "type": "relation"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text587532947",
          "max": 8,
          "min": 0,
          "name": "verdict",
          "pattern": "^(ok|nein)$",
          "presentable": false,
          "primaryKey": false,
          "required": true,
          "system": false,
          "type": "text"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text3485334036",
          "max": 500,
          "min": 0,
          "name": "note",
          "pattern": "",
          "presentable": false,
          "primaryKey": false,
          "required": false,
          "system": false,
          "type": "text"
        },
        {
          "hidden": false,
          "id": "autodate2990389176",
          "name": "created",
          "onCreate": true,
          "onUpdate": false,
          "presentable": false,
          "system": false,
          "type": "autodate"
        }
      ],
      "indexes": [
        "CREATE UNIQUE INDEX `idx_qconf_call_sub_voter` ON `quest_confirmations` (`call`, `submission`, `voter`)",
        "CREATE INDEX `idx_qconf_call_sub` ON `quest_confirmations` (`call`, `submission`)"
      ],
      "created": "2026-08-21 18:14:58.064Z",
      "updated": "2026-09-18 07:23:13.842Z",
      "system": false
    },
    {
      "id": "pbc_2769025244",
      "listRule": "@request.auth.id != \"\"",
      "viewRule": "@request.auth.id != \"\"",
      "createRule": null,
      "updateRule": null,
      "deleteRule": null,
      "name": "settings",
      "type": "base",
      "fields": [
        {
          "autogeneratePattern": "[a-z0-9]{15}",
          "help": "",
          "hidden": false,
          "id": "text3208210256",
          "max": 15,
          "min": 15,
          "name": "id",
          "pattern": "^[a-z0-9]+$",
          "presentable": false,
          "primaryKey": true,
          "required": true,
          "system": true,
          "type": "text"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text2324736937",
          "max": 120,
          "min": 0,
          "name": "key",
          "pattern": "^[a-z0-9][a-z0-9._-]*$",
          "presentable": false,
          "primaryKey": false,
          "required": true,
          "system": false,
          "type": "text"
        },
        {
          "help": "",
          "hidden": false,
          "id": "json494360628",
          "maxSize": 20000,
          "name": "value",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "json"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text3485334036",
          "max": 500,
          "min": 0,
          "name": "note",
          "pattern": "",
          "presentable": false,
          "primaryKey": false,
          "required": false,
          "system": false,
          "type": "text"
        },
        {
          "hidden": false,
          "id": "autodate2990389176",
          "name": "created",
          "onCreate": true,
          "onUpdate": false,
          "presentable": false,
          "system": false,
          "type": "autodate"
        },
        {
          "hidden": false,
          "id": "autodate3332085495",
          "name": "updated",
          "onCreate": true,
          "onUpdate": true,
          "presentable": false,
          "system": false,
          "type": "autodate"
        },
        {
          "help": "",
          "hidden": false,
          "id": "bool_settings_public",
          "name": "public",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "bool"
        }
      ],
      "indexes": [
        "CREATE UNIQUE INDEX `idx_settings_key` ON `settings` (`key`)"
      ],
      "created": "2026-08-26 07:37:44.503Z",
      "updated": "2026-09-18 07:23:13.846Z",
      "system": false
    },
    {
      "id": "pbc_1306902226",
      "listRule": "user = @request.auth.id || call.owner = @request.auth.id",
      "viewRule": "user = @request.auth.id || call.owner = @request.auth.id",
      "createRule": "@request.auth.id != \"\" && user = @request.auth.id",
      "updateRule": null,
      "deleteRule": null,
      "name": "quest_proofs",
      "type": "base",
      "fields": [
        {
          "autogeneratePattern": "[a-z0-9]{15}",
          "help": "",
          "hidden": false,
          "id": "text3208210256",
          "max": 15,
          "min": 15,
          "name": "id",
          "pattern": "^[a-z0-9]+$",
          "presentable": false,
          "primaryKey": true,
          "required": true,
          "system": true,
          "type": "text"
        },
        {
          "cascadeDelete": true,
          "collectionId": "pbc_592032537",
          "help": "",
          "hidden": false,
          "id": "relation3431870270",
          "maxSelect": 1,
          "minSelect": 0,
          "name": "call",
          "presentable": false,
          "required": true,
          "system": false,
          "type": "relation"
        },
        {
          "cascadeDelete": true,
          "collectionId": "_pb_users_auth_",
          "help": "",
          "hidden": false,
          "id": "relation2375276105",
          "maxSelect": 1,
          "minSelect": 0,
          "name": "user",
          "presentable": false,
          "required": true,
          "system": false,
          "type": "relation"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text3674561267",
          "max": 40,
          "min": 0,
          "name": "submission",
          "pattern": "",
          "presentable": false,
          "primaryKey": false,
          "required": true,
          "system": false,
          "type": "text"
        },
        {
          "help": "",
          "hidden": false,
          "id": "file3760176746",
          "maxSelect": 3,
          "maxSize": 2000000,
          "mimeTypes": [
            "image/jpeg",
            "image/png",
            "image/webp"
          ],
          "name": "images",
          "presentable": false,
          "protected": true,
          "required": false,
          "system": false,
          "thumbs": [
            "320x240"
          ],
          "type": "file"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text3485334036",
          "max": 500,
          "min": 0,
          "name": "note",
          "pattern": "",
          "presentable": false,
          "primaryKey": false,
          "required": false,
          "system": false,
          "type": "text"
        },
        {
          "hidden": false,
          "id": "autodate2990389176",
          "name": "created",
          "onCreate": true,
          "onUpdate": false,
          "presentable": false,
          "system": false,
          "type": "autodate"
        }
      ],
      "indexes": [
        "CREATE INDEX `idx_qproof_call_sub` ON `quest_proofs` (`call`, `submission`)",
        "CREATE INDEX `idx_qproof_created` ON `quest_proofs` (`created`)"
      ],
      "created": "2026-08-26 07:37:44.519Z",
      "updated": "2026-10-20 10:06:17.646Z",
      "system": false
    },
    {
      "id": "pbc_4102016198",
      "listRule": "owner = @request.auth.id",
      "viewRule": "owner = @request.auth.id",
      "createRule": "owner = @request.auth.id",
      "updateRule": "owner = @request.auth.id",
      "deleteRule": "owner = @request.auth.id",
      "name": "agent_settings",
      "type": "base",
      "fields": [
        {
          "autogeneratePattern": "[a-z0-9]{15}",
          "help": "",
          "hidden": false,
          "id": "text3208210256",
          "max": 15,
          "min": 15,
          "name": "id",
          "pattern": "^[a-z0-9]+$",
          "presentable": false,
          "primaryKey": true,
          "required": true,
          "system": true,
          "type": "text"
        },
        {
          "cascadeDelete": true,
          "collectionId": "_pb_users_auth_",
          "help": "",
          "hidden": false,
          "id": "relation3479234172",
          "maxSelect": 1,
          "minSelect": 0,
          "name": "owner",
          "presentable": false,
          "required": true,
          "system": false,
          "type": "relation"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text2324736937",
          "max": 120,
          "min": 0,
          "name": "key",
          "pattern": "^[a-z0-9][a-z0-9._-]*$",
          "presentable": false,
          "primaryKey": false,
          "required": true,
          "system": false,
          "type": "text"
        },
        {
          "help": "",
          "hidden": false,
          "id": "json494360628",
          "maxSize": 20000,
          "name": "value",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "json"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text3485334036",
          "max": 500,
          "min": 0,
          "name": "note",
          "pattern": "",
          "presentable": false,
          "primaryKey": false,
          "required": false,
          "system": false,
          "type": "text"
        },
        {
          "hidden": false,
          "id": "autodate2990389176",
          "name": "created",
          "onCreate": true,
          "onUpdate": false,
          "presentable": false,
          "system": false,
          "type": "autodate"
        },
        {
          "hidden": false,
          "id": "autodate3332085495",
          "name": "updated",
          "onCreate": true,
          "onUpdate": true,
          "presentable": false,
          "system": false,
          "type": "autodate"
        }
      ],
      "indexes": [
        "CREATE UNIQUE INDEX `idx_agent_settings_owner_key` ON `agent_settings` (`owner`,`key`)"
      ],
      "created": "2026-09-01 18:56:43.099Z",
      "updated": "2026-09-18 07:23:13.855Z",
      "system": false
    },
    {
      "id": "pbc_2460282052",
      "listRule": "",
      "viewRule": "",
      "createRule": null,
      "updateRule": null,
      "deleteRule": null,
      "name": "public_settings",
      "type": "view",
      "fields": [
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text3208210256",
          "max": 0,
          "min": 0,
          "name": "id",
          "pattern": "^[a-z0-9]+$",
          "presentable": false,
          "primaryKey": true,
          "required": true,
          "system": true,
          "type": "text"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "_clone_fHyZ",
          "max": 120,
          "min": 0,
          "name": "key",
          "pattern": "^[a-z0-9][a-z0-9._-]*$",
          "presentable": false,
          "primaryKey": false,
          "required": true,
          "system": false,
          "type": "text"
        },
        {
          "help": "",
          "hidden": false,
          "id": "_clone_GkdF",
          "maxSize": 20000,
          "name": "value",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "json"
        },
        {
          "hidden": false,
          "id": "_clone_9vTB",
          "name": "updated",
          "onCreate": true,
          "onUpdate": true,
          "presentable": false,
          "system": false,
          "type": "autodate"
        }
      ],
      "indexes": [],
      "created": "2026-09-11 14:31:53.909Z",
      "updated": "2026-09-11 14:31:53.909Z",
      "system": false,
      "viewQuery": "SELECT id, key, value, updated FROM settings WHERE public = 1"
    },
    {
      "id": "pbc_2178690610",
      "listRule": "to = @request.auth.id",
      "viewRule": "to = @request.auth.id",
      "createRule": null,
      "updateRule": null,
      "deleteRule": "to = @request.auth.id",
      "name": "chat_inbox",
      "type": "base",
      "fields": [
        {
          "autogeneratePattern": "[a-z0-9]{15}",
          "help": "",
          "hidden": false,
          "id": "text3208210256",
          "max": 15,
          "min": 15,
          "name": "id",
          "pattern": "^[a-z0-9]+$",
          "presentable": false,
          "primaryKey": true,
          "required": true,
          "system": true,
          "type": "text"
        },
        {
          "cascadeDelete": true,
          "collectionId": "_pb_users_auth_",
          "help": "",
          "hidden": false,
          "id": "relation3105530224",
          "maxSelect": 1,
          "minSelect": 0,
          "name": "from",
          "presentable": false,
          "required": true,
          "system": false,
          "type": "relation"
        },
        {
          "cascadeDelete": true,
          "collectionId": "_pb_users_auth_",
          "help": "",
          "hidden": false,
          "id": "relation3616002756",
          "maxSelect": 1,
          "minSelect": 0,
          "name": "to",
          "presentable": false,
          "required": true,
          "system": false,
          "type": "relation"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text2829954028",
          "max": 64,
          "min": 0,
          "name": "object",
          "pattern": "",
          "presentable": false,
          "primaryKey": false,
          "required": false,
          "system": false,
          "type": "text"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text999008199",
          "max": 2000,
          "min": 0,
          "name": "text",
          "pattern": "",
          "presentable": false,
          "primaryKey": false,
          "required": true,
          "system": false,
          "type": "text"
        },
        {
          "help": "",
          "hidden": false,
          "id": "json3622966325",
          "maxSize": 8192,
          "name": "meta",
          "presentable": false,
          "required": false,
          "system": false,
          "type": "json"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text3280375435",
          "max": 40,
          "min": 0,
          "name": "ts",
          "pattern": "",
          "presentable": false,
          "primaryKey": false,
          "required": true,
          "system": false,
          "type": "text"
        },
        {
          "hidden": false,
          "id": "autodate2990389176",
          "name": "created",
          "onCreate": true,
          "onUpdate": false,
          "presentable": false,
          "system": false,
          "type": "autodate"
        }
      ],
      "indexes": [
        "CREATE INDEX `idx_chat_inbox_to` ON `chat_inbox` (`to`, `created`)"
      ],
      "created": "2026-10-22 07:47:08.842Z",
      "updated": "2026-10-22 07:47:08.842Z",
      "system": false
    },
    {
      "id": "pbc_274306238",
      "listRule": "from = @request.auth.id || to = @request.auth.id",
      "viewRule": "from = @request.auth.id || to = @request.auth.id",
      "createRule": "@request.auth.id != \"\" && from = @request.auth.id && status = \"invited\"",
      "updateRule": "to = @request.auth.id",
      "deleteRule": "from = @request.auth.id || to = @request.auth.id",
      "name": "friendships",
      "type": "base",
      "fields": [
        {
          "autogeneratePattern": "[a-z0-9]{15}",
          "help": "",
          "hidden": false,
          "id": "text3208210256",
          "max": 15,
          "min": 15,
          "name": "id",
          "pattern": "^[a-z0-9]+$",
          "presentable": false,
          "primaryKey": true,
          "required": true,
          "system": true,
          "type": "text"
        },
        {
          "cascadeDelete": true,
          "collectionId": "_pb_users_auth_",
          "help": "",
          "hidden": false,
          "id": "relation3105530224",
          "maxSelect": 1,
          "minSelect": 0,
          "name": "from",
          "presentable": false,
          "required": true,
          "system": false,
          "type": "relation"
        },
        {
          "cascadeDelete": true,
          "collectionId": "_pb_users_auth_",
          "help": "",
          "hidden": false,
          "id": "relation3616002756",
          "maxSelect": 1,
          "minSelect": 0,
          "name": "to",
          "presentable": false,
          "required": true,
          "system": false,
          "type": "relation"
        },
        {
          "help": "",
          "hidden": false,
          "id": "select2063623452",
          "maxSelect": 1,
          "name": "status",
          "presentable": false,
          "required": true,
          "system": false,
          "type": "select",
          "values": [
            "invited",
            "accepted",
            "declined"
          ]
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text733324261",
          "max": 120,
          "min": 0,
          "name": "from_name",
          "pattern": "",
          "presentable": false,
          "primaryKey": false,
          "required": false,
          "system": false,
          "type": "text"
        },
        {
          "autogeneratePattern": "",
          "help": "",
          "hidden": false,
          "id": "text3117248457",
          "max": 120,
          "min": 0,
          "name": "to_name",
          "pattern": "",
          "presentable": false,
          "primaryKey": false,
          "required": false,
          "system": false,
          "type": "text"
        },
        {
          "hidden": false,
          "id": "autodate2990389176",
          "name": "created",
          "onCreate": true,
          "onUpdate": false,
          "presentable": false,
          "system": false,
          "type": "autodate"
        },
        {
          "hidden": false,
          "id": "autodate3332085495",
          "name": "updated",
          "onCreate": true,
          "onUpdate": true,
          "presentable": false,
          "system": false,
          "type": "autodate"
        }
      ],
      "indexes": [
        "CREATE UNIQUE INDEX `idx_friendships_pair` ON `friendships` (`from`, `to`)",
        "CREATE INDEX `idx_friendships_to` ON `friendships` (`to`, `status`)"
      ],
      "created": "2026-10-23 08:42:50.601Z",
      "updated": "2026-10-23 08:42:50.601Z",
      "system": false
    }
  ]

  // BESTEHENDE INSTALLATION: Indizes vorhandener Collections BEHALTEN und nur
  // ergänzen. PocketBase weigert sich, einen vorhandenen Unique-Index auf einem
  // Systemfeld zu entfernen — Datenbanken der HeimatRadar-Vorgängerversion
  // tragen z. B. einen auf `users.id`. Ein Abzug, der die Liste ersetzt, ließe
  // die Migration scheitern, und PocketBase startete nicht mehr (gemessen).
  // Gleicher Name → neue Definition gewinnt; alles andere bleibt stehen.
  const indexName = (sql) => (String(sql).match(/INDEX\s+`?([^`\s]+)`?/i) || [])[1] || String(sql)
  for (let k = 0; k < collections.length; k++) {
    const c = collections[k]
    let vorhanden = null
    try { vorhanden = app.findCollectionByNameOrId(c.id) } catch (err) {
      try { vorhanden = app.findCollectionByNameOrId(c.name) } catch (e2) { vorhanden = null }
    }
    if (!vorhanden) continue
    const neu = c.indexes || []
    const neuNamen = {}
    for (let i = 0; i < neu.length; i++) neuNamen[indexName(neu[i])] = true
    const behalten = []
    const alt = vorhanden.indexes || []
    for (let i = 0; i < alt.length; i++) if (!neuNamen[indexName(alt[i])]) behalten.push(alt[i])
    c.indexes = behalten.concat(neu)
  }

  app.importCollections(collections, false)
}, (app) => {
  // kein automatisches Down — ein Schema-Drop wäre destruktiv.
})
