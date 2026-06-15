/// <reference path="../pb_data/types.d.ts" />
//
// HeimatRadar — Initiales Schema in einem Schritt.
//
// Macht eine FRISCHE Instanz aus dem Leeren lauffaehig. importCollections mit
// deleteMissing=false ist idempotent: legt fehlende Collections an, laesst
// vorhandene unangetastet (Records bleiben unberuehrt).
//
// Collections: users (+ telefon/app_data), objects, object_permissions,
// effective_permissions, groups.

migrate((app) => {
  const collections = [
    {
        "id":  "_pb_users_auth_",
        "listRule":  "id = @request.auth.id",
        "viewRule":  "id = @request.auth.id",
        "createRule":  "",
        "updateRule":  "id = @request.auth.id",
        "deleteRule":  "id = @request.auth.id",
        "name":  "users",
        "type":  "auth",
        "fields":  [
                       {
                           "autogeneratePattern":  "[a-z0-9]{15}",
                           "hidden":  false,
                           "id":  "text3208210256",
                           "max":  15,
                           "min":  15,
                           "name":  "id",
                           "pattern":  "^[a-z0-9]+$",
                           "presentable":  false,
                           "primaryKey":  true,
                           "required":  true,
                           "system":  true,
                           "type":  "text"
                       },
                       {
                           "cost":  0,
                           "hidden":  true,
                           "id":  "password901924565",
                           "max":  0,
                           "min":  8,
                           "name":  "password",
                           "pattern":  "",
                           "presentable":  false,
                           "required":  true,
                           "system":  true,
                           "type":  "password"
                       },
                       {
                           "autogeneratePattern":  "[a-zA-Z0-9]{50}",
                           "hidden":  true,
                           "id":  "text2504183744",
                           "max":  60,
                           "min":  30,
                           "name":  "tokenKey",
                           "pattern":  "",
                           "presentable":  false,
                           "primaryKey":  false,
                           "required":  true,
                           "system":  true,
                           "type":  "text"
                       },
                       {
                           "exceptDomains":  null,
                           "hidden":  false,
                           "id":  "email3885137012",
                           "name":  "email",
                           "onlyDomains":  null,
                           "presentable":  false,
                           "required":  true,
                           "system":  true,
                           "type":  "email"
                       },
                       {
                           "hidden":  false,
                           "id":  "bool1547992806",
                           "name":  "emailVisibility",
                           "presentable":  false,
                           "required":  false,
                           "system":  true,
                           "type":  "bool"
                       },
                       {
                           "hidden":  false,
                           "id":  "bool256245529",
                           "name":  "verified",
                           "presentable":  false,
                           "required":  false,
                           "system":  true,
                           "type":  "bool"
                       },
                       {
                           "autogeneratePattern":  "",
                           "hidden":  false,
                           "id":  "text1579384326",
                           "max":  255,
                           "min":  0,
                           "name":  "name",
                           "pattern":  "",
                           "presentable":  false,
                           "primaryKey":  false,
                           "required":  false,
                           "system":  false,
                           "type":  "text"
                       },
                       {
                           "hidden":  false,
                           "id":  "file376926767",
                           "maxSelect":  1,
                           "maxSize":  0,
                           "mimeTypes":  [
                                             "image/jpeg",
                                             "image/png",
                                             "image/svg+xml",
                                             "image/gif",
                                             "image/webp"
                                         ],
                           "name":  "avatar",
                           "presentable":  false,
                           "protected":  false,
                           "required":  false,
                           "system":  false,
                           "thumbs":  null,
                           "type":  "file"
                       },
                       {
                           "hidden":  false,
                           "id":  "json4179550169",
                           "maxSize":  0,
                           "name":  "default_permissions",
                           "presentable":  false,
                           "required":  false,
                           "system":  false,
                           "type":  "json"
                       },
                       {
                           "hidden":  false,
                           "id":  "autodate2990389176",
                           "name":  "created",
                           "onCreate":  true,
                           "onUpdate":  false,
                           "presentable":  false,
                           "system":  false,
                           "type":  "autodate"
                       },
                       {
                           "hidden":  false,
                           "id":  "autodate3332085495",
                           "name":  "updated",
                           "onCreate":  true,
                           "onUpdate":  true,
                           "presentable":  false,
                           "system":  false,
                           "type":  "autodate"
                       },
                       {
                           "autogeneratePattern":  "",
                           "hidden":  false,
                           "id":  "text_hr_telefon",
                           "max":  25,
                           "min":  0,
                           "name":  "telefon",
                           "pattern":  "",
                           "presentable":  false,
                           "primaryKey":  false,
                           "required":  false,
                           "system":  false,
                           "type":  "text"
                       },
                       {
                           "hidden":  false,
                           "id":  "json_hr_app_data",
                           "maxSize":  0,
                           "name":  "app_data",
                           "presentable":  false,
                           "required":  false,
                           "system":  false,
                           "type":  "json"
                       }
                   ],
        "indexes":  [
                        "CREATE UNIQUE INDEX `idx_tokenKey__pb_users_auth_` ON `users` (`tokenKey`)",
                        "CREATE UNIQUE INDEX `idx_email__pb_users_auth_` ON `users` (`email`) WHERE `email` != \u0027\u0027"
                    ],
        "created":  "2026-02-18 10:51:21.513Z",
        "updated":  "2026-06-15 17:34:36.807Z",
        "system":  false,
        "authRule":  "",
        "manageRule":  null,
        "authAlert":  {
                          "enabled":  true,
                          "emailTemplate":  {
                                                "subject":  "Login from a new location",
                                                "body":  "\u003cp\u003eHello,\u003c/p\u003e\n\u003cp\u003eWe noticed a login to your {APP_NAME} account from a new location:\u003c/p\u003e\n\u003cp\u003e\u003cem\u003e{ALERT_INFO}\u003c/em\u003e\u003c/p\u003e\n\u003cp\u003e\u003cstrong\u003eIf this wasn\u0027t you, you should immediately change your {APP_NAME} account password to revoke access from all other locations.\u003c/strong\u003e\u003c/p\u003e\n\u003cp\u003eIf this was you, you may disregard this email.\u003c/p\u003e\n\u003cp\u003e\n  Thanks,\u003cbr/\u003e\n  {APP_NAME} team\n\u003c/p\u003e"
                                            }
                      },
        "oauth2":  {
                       "providers":  [

                                     ],
                       "mappedFields":  {
                                            "id":  "",
                                            "name":  "name",
                                            "username":  "",
                                            "avatarURL":  "avatar"
                                        },
                       "enabled":  false
                   },
        "passwordAuth":  {
                             "enabled":  true,
                             "identityFields":  [
                                                    "email"
                                                ]
                         },
        "mfa":  {
                    "enabled":  false,
                    "duration":  1800,
                    "rule":  ""
                },
        "otp":  {
                    "enabled":  false,
                    "duration":  180,
                    "length":  8,
                    "emailTemplate":  {
                                          "subject":  "OTP for {APP_NAME}",
                                          "body":  "\u003cp\u003eHello,\u003c/p\u003e\n\u003cp\u003eYour one-time password is: \u003cstrong\u003e{OTP}\u003c/strong\u003e\u003c/p\u003e\n\u003cp\u003e\u003ci\u003eIf you didn\u0027t ask for the one-time password, you can ignore this email.\u003c/i\u003e\u003c/p\u003e\n\u003cp\u003e\n  Thanks,\u003cbr/\u003e\n  {APP_NAME} team\n\u003c/p\u003e"
                                      }
                },
        "authToken":  {
                          "duration":  604800
                      },
        "passwordResetToken":  {
                                   "duration":  1800
                               },
        "emailChangeToken":  {
                                 "duration":  1800
                             },
        "verificationToken":  {
                                  "duration":  259200
                              },
        "fileToken":  {
                          "duration":  180
                      },
        "verificationTemplate":  {
                                     "subject":  "Verify your {APP_NAME} email",
                                     "body":  "\u003cp\u003eHello,\u003c/p\u003e\n\u003cp\u003eThank you for joining us at {APP_NAME}.\u003c/p\u003e\n\u003cp\u003eClick on the button below to verify your email address.\u003c/p\u003e\n\u003cp\u003e\n  \u003ca class=\"btn\" href=\"{APP_URL}/_/#/auth/confirm-verification/{TOKEN}\" target=\"_blank\" rel=\"noopener\"\u003eVerify\u003c/a\u003e\n\u003c/p\u003e\n\u003cp\u003e\n  Thanks,\u003cbr/\u003e\n  {APP_NAME} team\n\u003c/p\u003e"
                                 },
        "resetPasswordTemplate":  {
                                      "subject":  "Reset your {APP_NAME} password",
                                      "body":  "\u003cp\u003eHello,\u003c/p\u003e\n\u003cp\u003eClick on the button below to reset your password.\u003c/p\u003e\n\u003cp\u003e\n  \u003ca class=\"btn\" href=\"{APP_URL}/_/#/auth/confirm-password-reset/{TOKEN}\" target=\"_blank\" rel=\"noopener\"\u003eReset password\u003c/a\u003e\n\u003c/p\u003e\n\u003cp\u003e\u003ci\u003eIf you didn\u0027t ask to reset your password, you can ignore this email.\u003c/i\u003e\u003c/p\u003e\n\u003cp\u003e\n  Thanks,\u003cbr/\u003e\n  {APP_NAME} team\n\u003c/p\u003e"
                                  },
        "confirmEmailChangeTemplate":  {
                                           "subject":  "Confirm your {APP_NAME} new email address",
                                           "body":  "\u003cp\u003eHello,\u003c/p\u003e\n\u003cp\u003eClick on the button below to confirm your new email address.\u003c/p\u003e\n\u003cp\u003e\n  \u003ca class=\"btn\" href=\"{APP_URL}/_/#/auth/confirm-email-change/{TOKEN}\" target=\"_blank\" rel=\"noopener\"\u003eConfirm new email\u003c/a\u003e\n\u003c/p\u003e\n\u003cp\u003e\u003ci\u003eIf you didn\u0027t ask to change your email address, you can ignore this email.\u003c/i\u003e\u003c/p\u003e\n\u003cp\u003e\n  Thanks,\u003cbr/\u003e\n  {APP_NAME} team\n\u003c/p\u003e"
                                       }
    },
    {
        "id":  "pbc_592032537",
        "listRule":  "owner = @request.auth.id || (@collection.effective_permissions.object ?= id \u0026\u0026 @collection.effective_permissions.user ?= @request.auth.id \u0026\u0026 @collection.effective_permissions.rights ?~ \"view\") || (@collection.object_permissions.object ?= id \u0026\u0026 @collection.object_permissions.rights ?~ \"view\" \u0026\u0026 (@collection.object_permissions.subject_type ?= \"everyone\" || (@collection.object_permissions.subject_type ?= \"authenticated\" \u0026\u0026 @request.auth.id != \"\") || (@collection.object_permissions.subject_type ?= \"anonymous\" \u0026\u0026 @request.auth.id = \"\")))",
        "viewRule":  "owner = @request.auth.id || (@collection.effective_permissions.object ?= id \u0026\u0026 @collection.effective_permissions.user ?= @request.auth.id \u0026\u0026 @collection.effective_permissions.rights ?~ \"view\") || (@collection.object_permissions.object ?= id \u0026\u0026 @collection.object_permissions.rights ?~ \"view\" \u0026\u0026 (@collection.object_permissions.subject_type ?= \"everyone\" || (@collection.object_permissions.subject_type ?= \"authenticated\" \u0026\u0026 @request.auth.id != \"\") || (@collection.object_permissions.subject_type ?= \"anonymous\" \u0026\u0026 @request.auth.id = \"\")))",
        "createRule":  "@request.auth.id != \"\"",
        "updateRule":  "owner = @request.auth.id || (@collection.effective_permissions.object = id \u0026\u0026 @collection.effective_permissions.user = @request.auth.id \u0026\u0026 @collection.effective_permissions.rights ?~ \"edit\")",
        "deleteRule":  "@request.auth.id = owner.id",
        "name":  "objects",
        "type":  "base",
        "fields":  [
                       {
                           "autogeneratePattern":  "[a-z0-9]{15}",
                           "hidden":  false,
                           "id":  "text3208210256",
                           "max":  15,
                           "min":  15,
                           "name":  "id",
                           "pattern":  "^[a-z0-9]+$",
                           "presentable":  false,
                           "primaryKey":  true,
                           "required":  true,
                           "system":  true,
                           "type":  "text"
                       },
                       {
                           "autogeneratePattern":  "",
                           "hidden":  false,
                           "id":  "text1579384326",
                           "max":  32,
                           "min":  0,
                           "name":  "name",
                           "pattern":  "",
                           "presentable":  false,
                           "primaryKey":  false,
                           "required":  false,
                           "system":  false,
                           "type":  "text"
                       },
                       {
                           "exceptDomains":  null,
                           "hidden":  false,
                           "id":  "url2251663417",
                           "name":  "model_url",
                           "onlyDomains":  null,
                           "presentable":  false,
                           "required":  false,
                           "system":  false,
                           "type":  "url"
                       },
                       {
                           "autogeneratePattern":  "",
                           "hidden":  false,
                           "id":  "text2363381545",
                           "max":  0,
                           "min":  0,
                           "name":  "type",
                           "pattern":  "",
                           "presentable":  false,
                           "primaryKey":  false,
                           "required":  false,
                           "system":  false,
                           "type":  "text"
                       },
                       {
                           "hidden":  false,
                           "id":  "number2499937429",
                           "max":  null,
                           "min":  null,
                           "name":  "lat",
                           "onlyInt":  false,
                           "presentable":  false,
                           "required":  false,
                           "system":  false,
                           "type":  "number"
                       },
                       {
                           "hidden":  false,
                           "id":  "number4142125153",
                           "max":  null,
                           "min":  null,
                           "name":  "lon",
                           "onlyInt":  false,
                           "presentable":  false,
                           "required":  false,
                           "system":  false,
                           "type":  "number"
                       },
                       {
                           "hidden":  false,
                           "id":  "number3150619954",
                           "max":  null,
                           "min":  null,
                           "name":  "altitude",
                           "onlyInt":  false,
                           "presentable":  false,
                           "required":  false,
                           "system":  false,
                           "type":  "number"
                       },
                       {
                           "hidden":  false,
                           "id":  "json696031473",
                           "maxSize":  0,
                           "name":  "rotation",
                           "presentable":  false,
                           "required":  false,
                           "system":  false,
                           "type":  "json"
                       },
                       {
                           "hidden":  false,
                           "id":  "json3964020100",
                           "maxSize":  0,
                           "name":  "scale",
                           "presentable":  false,
                           "required":  false,
                           "system":  false,
                           "type":  "json"
                       },
                       {
                           "hidden":  false,
                           "id":  "json2744374011",
                           "maxSize":  0,
                           "name":  "state",
                           "presentable":  false,
                           "required":  false,
                           "system":  false,
                           "type":  "json"
                       },
                       {
                           "hidden":  false,
                           "id":  "bool3809084342",
                           "name":  "public_read",
                           "presentable":  false,
                           "required":  false,
                           "system":  false,
                           "type":  "bool"
                       },
                       {
                           "cascadeDelete":  false,
                           "collectionId":  "_pb_users_auth_",
                           "hidden":  false,
                           "id":  "relation3479234172",
                           "maxSelect":  1,
                           "minSelect":  0,
                           "name":  "owner",
                           "presentable":  false,
                           "required":  false,
                           "system":  false,
                           "type":  "relation"
                       },
                       {
                           "autogeneratePattern":  "",
                           "hidden":  false,
                           "id":  "text2161687451",
                           "max":  64,
                           "min":  0,
                           "name":  "animation_state",
                           "pattern":  "",
                           "presentable":  false,
                           "primaryKey":  false,
                           "required":  false,
                           "system":  false,
                           "type":  "text"
                       },
                       {
                           "hidden":  false,
                           "id":  "json88666607",
                           "maxSize":  0,
                           "name":  "actions",
                           "presentable":  false,
                           "required":  false,
                           "system":  false,
                           "type":  "json"
                       },
                       {
                           "hidden":  false,
                           "id":  "autodate2990389176",
                           "name":  "created",
                           "onCreate":  true,
                           "onUpdate":  false,
                           "presentable":  false,
                           "system":  false,
                           "type":  "autodate"
                       },
                       {
                           "hidden":  false,
                           "id":  "autodate3332085495",
                           "name":  "updated",
                           "onCreate":  true,
                           "onUpdate":  true,
                           "presentable":  false,
                           "system":  false,
                           "type":  "autodate"
                       }
                   ],
        "indexes":  [

                    ],
        "created":  "2026-02-18 11:45:41.397Z",
        "updated":  "2026-05-29 11:10:58.230Z",
        "system":  false
    },
    {
        "id":  "pbc_3346940990",
        "listRule":  "@request.auth.id != \"\"",
        "viewRule":  "@request.auth.id != \"\"",
        "createRule":  "@request.auth.id != \"\"",
        "updateRule":  "owner = @request.auth.id",
        "deleteRule":  "owner = @request.auth.id",
        "name":  "groups",
        "type":  "base",
        "fields":  [
                       {
                           "autogeneratePattern":  "[a-z0-9]{15}",
                           "hidden":  false,
                           "id":  "text3208210256",
                           "max":  15,
                           "min":  15,
                           "name":  "id",
                           "pattern":  "^[a-z0-9]+$",
                           "presentable":  false,
                           "primaryKey":  true,
                           "required":  true,
                           "system":  true,
                           "type":  "text"
                       },
                       {
                           "autogeneratePattern":  "",
                           "hidden":  false,
                           "id":  "text1579384326",
                           "max":  128,
                           "min":  1,
                           "name":  "name",
                           "pattern":  "",
                           "presentable":  false,
                           "primaryKey":  false,
                           "required":  true,
                           "system":  false,
                           "type":  "text"
                       },
                       {
                           "cascadeDelete":  false,
                           "collectionId":  "_pb_users_auth_",
                           "hidden":  false,
                           "id":  "relation3479234172",
                           "maxSelect":  1,
                           "minSelect":  0,
                           "name":  "owner",
                           "presentable":  false,
                           "required":  false,
                           "system":  false,
                           "type":  "relation"
                       },
                       {
                           "cascadeDelete":  false,
                           "collectionId":  "_pb_users_auth_",
                           "hidden":  false,
                           "id":  "relation1168167679",
                           "maxSelect":  999,
                           "minSelect":  0,
                           "name":  "members",
                           "presentable":  false,
                           "required":  false,
                           "system":  false,
                           "type":  "relation"
                       },
                       {
                           "cascadeDelete":  false,
                           "collectionId":  "pbc_3346940990",
                           "hidden":  false,
                           "id":  "relation2517741909",
                           "maxSelect":  999,
                           "minSelect":  0,
                           "name":  "subgroups",
                           "presentable":  false,
                           "required":  false,
                           "system":  false,
                           "type":  "relation"
                       },
                       {
                           "hidden":  false,
                           "id":  "autodate2990389176",
                           "name":  "created",
                           "onCreate":  true,
                           "onUpdate":  false,
                           "presentable":  false,
                           "system":  false,
                           "type":  "autodate"
                       },
                       {
                           "hidden":  false,
                           "id":  "autodate3332085495",
                           "name":  "updated",
                           "onCreate":  true,
                           "onUpdate":  true,
                           "presentable":  false,
                           "system":  false,
                           "type":  "autodate"
                       }
                   ],
        "indexes":  [

                    ],
        "created":  "2026-05-22 08:45:12.641Z",
        "updated":  "2026-05-22 08:46:32.765Z",
        "system":  false
    },
    {
        "id":  "pbc_2237939851",
        "listRule":  "object.owner = @request.auth.id",
        "viewRule":  "object.owner = @request.auth.id",
        "createRule":  "object.owner = @request.auth.id",
        "updateRule":  "object.owner = @request.auth.id",
        "deleteRule":  "object.owner = @request.auth.id",
        "name":  "object_permissions",
        "type":  "base",
        "fields":  [
                       {
                           "autogeneratePattern":  "[a-z0-9]{15}",
                           "hidden":  false,
                           "id":  "text3208210256",
                           "max":  15,
                           "min":  15,
                           "name":  "id",
                           "pattern":  "^[a-z0-9]+$",
                           "presentable":  false,
                           "primaryKey":  true,
                           "required":  true,
                           "system":  true,
                           "type":  "text"
                       },
                       {
                           "cascadeDelete":  true,
                           "collectionId":  "pbc_592032537",
                           "hidden":  false,
                           "id":  "relation2829954028",
                           "maxSelect":  1,
                           "minSelect":  0,
                           "name":  "object",
                           "presentable":  false,
                           "required":  true,
                           "system":  false,
                           "type":  "relation"
                       },
                       {
                           "hidden":  false,
                           "id":  "select504681458",
                           "maxSelect":  1,
                           "name":  "subject_type",
                           "presentable":  false,
                           "required":  true,
                           "system":  false,
                           "type":  "select",
                           "values":  [
                                          "user",
                                          "group",
                                          "authenticated",
                                          "anonymous",
                                          "everyone"
                                      ]
                       },
                       {
                           "autogeneratePattern":  "",
                           "hidden":  false,
                           "id":  "text4224597626",
                           "max":  0,
                           "min":  0,
                           "name":  "subject",
                           "pattern":  "",
                           "presentable":  false,
                           "primaryKey":  false,
                           "required":  false,
                           "system":  false,
                           "type":  "text"
                       },
                       {
                           "hidden":  false,
                           "id":  "select23122179",
                           "maxSelect":  4,
                           "name":  "rights",
                           "presentable":  false,
                           "required":  false,
                           "system":  false,
                           "type":  "select",
                           "values":  [
                                          "view",
                                          "edit",
                                          "move",
                                          "owner"
                                      ]
                       },
                       {
                           "hidden":  false,
                           "id":  "json2638574667",
                           "maxSize":  0,
                           "name":  "interact_actions",
                           "presentable":  false,
                           "required":  false,
                           "system":  false,
                           "type":  "json"
                       },
                       {
                           "hidden":  false,
                           "id":  "autodate2990389176",
                           "name":  "created",
                           "onCreate":  true,
                           "onUpdate":  false,
                           "presentable":  false,
                           "system":  false,
                           "type":  "autodate"
                       },
                       {
                           "hidden":  false,
                           "id":  "autodate3332085495",
                           "name":  "updated",
                           "onCreate":  true,
                           "onUpdate":  true,
                           "presentable":  false,
                           "system":  false,
                           "type":  "autodate"
                       }
                   ],
        "indexes":  [
                        "CREATE UNIQUE INDEX `idx_object_perm_unique` ON `object_permissions` (\n  `object`,\n  `subject_type`,\n  `subject`\n)"
                    ],
        "created":  "2026-05-22 09:06:34.154Z",
        "updated":  "2026-05-22 09:12:14.114Z",
        "system":  false
    },
    {
        "id":  "pbc_4105781894",
        "listRule":  "user = @request.auth.id",
        "viewRule":  "user = @request.auth.id",
        "createRule":  "object.owner = @request.auth.id",
        "updateRule":  "object.owner = @request.auth.id",
        "deleteRule":  "object.owner = @request.auth.id",
        "name":  "effective_permissions",
        "type":  "base",
        "fields":  [
                       {
                           "autogeneratePattern":  "[a-z0-9]{15}",
                           "hidden":  false,
                           "id":  "text3208210256",
                           "max":  15,
                           "min":  15,
                           "name":  "id",
                           "pattern":  "^[a-z0-9]+$",
                           "presentable":  false,
                           "primaryKey":  true,
                           "required":  true,
                           "system":  true,
                           "type":  "text"
                       },
                       {
                           "cascadeDelete":  true,
                           "collectionId":  "_pb_users_auth_",
                           "hidden":  false,
                           "id":  "relation2375276105",
                           "maxSelect":  1,
                           "minSelect":  0,
                           "name":  "user",
                           "presentable":  false,
                           "required":  true,
                           "system":  false,
                           "type":  "relation"
                       },
                       {
                           "cascadeDelete":  true,
                           "collectionId":  "pbc_592032537",
                           "hidden":  false,
                           "id":  "relation2829954028",
                           "maxSelect":  1,
                           "minSelect":  0,
                           "name":  "object",
                           "presentable":  false,
                           "required":  true,
                           "system":  false,
                           "type":  "relation"
                       },
                       {
                           "hidden":  false,
                           "id":  "select23122179",
                           "maxSelect":  4,
                           "name":  "rights",
                           "presentable":  false,
                           "required":  false,
                           "system":  false,
                           "type":  "select",
                           "values":  [
                                          "view",
                                          "edit",
                                          "move",
                                          "owner"
                                      ]
                       },
                       {
                           "hidden":  false,
                           "id":  "json2638574667",
                           "maxSize":  0,
                           "name":  "interact_actions",
                           "presentable":  false,
                           "required":  false,
                           "system":  false,
                           "type":  "json"
                       },
                       {
                           "hidden":  false,
                           "id":  "autodate2990389176",
                           "name":  "created",
                           "onCreate":  true,
                           "onUpdate":  false,
                           "presentable":  false,
                           "system":  false,
                           "type":  "autodate"
                       },
                       {
                           "hidden":  false,
                           "id":  "autodate3332085495",
                           "name":  "updated",
                           "onCreate":  true,
                           "onUpdate":  true,
                           "presentable":  false,
                           "system":  false,
                           "type":  "autodate"
                       }
                   ],
        "indexes":  [
                        "CREATE UNIQUE INDEX `idx_eff_perm_unique` ON `effective_permissions` (\n  `user`,\n  `object`\n)"
                    ],
        "created":  "2026-05-22 09:11:39.390Z",
        "updated":  "2026-05-22 11:31:48.457Z",
        "system":  false
    }
]
  app.importCollections(collections, false)
}, (app) => {
  // kein automatisches Down — ein Schema-Drop waere destruktiv.
})
