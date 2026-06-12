/// <reference path="../pb_data/types.d.ts" />
//
// users: Name darf mehrfach vorkommen + ist optional.
//
//   - Unique-Index auf `name` entfernen (mehrere Teilnehmende dürfen denselben
//     Namen tragen). Login hängt nur an der E-Mail (identityFields=[email]),
//     Name-Uniqueness ist dafür irrelevant.
//   - `name` required → false (passt zur Registrierungs-Route, in der Name
//     optional ist, und zum ursprünglichen Ajna-Schema).
//
// Hinweis: Der Name-Unique-Index + name:required kamen über die kopierte
// Ajna-Dev-DB mit; in Ajnas committed Schema ist name optional & nicht unique.

migrate((app) => {
  const c = app.findCollectionByNameOrId("_pb_users_auth_")
  c.indexes = c.indexes.filter((ix) => ix.indexOf("(`name`)") === -1)
  const name = c.fields.getByName("name")
  if (name) name.required = false
  return app.save(c)
}, (app) => {
  const c = app.findCollectionByNameOrId("_pb_users_auth_")
  const name = c.fields.getByName("name")
  if (name) name.required = true
  if (!c.indexes.some((ix) => ix.indexOf("(`name`)") !== -1)) {
    c.indexes.push("CREATE UNIQUE INDEX `idx_3SaF9RhB5p` ON `users` (`name`)")
  }
  return app.save(c)
})
