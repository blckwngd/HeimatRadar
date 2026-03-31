/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_1217325658")

  // update field
  collection.fields.addAt(12, new Field({
    "autogeneratePattern": "[A-Za-z0-9]{10}",
    "hidden": false,
    "id": "text1597481275",
    "max": 10,
    "min": 10,
    "name": "token",
    "pattern": "^[A-Za-z0-9]{10}$",
    "presentable": false,
    "primaryKey": false,
    "required": true,
    "system": false,
    "type": "text"
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_1217325658")

  // update field
  collection.fields.addAt(12, new Field({
    "autogeneratePattern": "[a-z0-9]{10}",
    "hidden": false,
    "id": "text1597481275",
    "max": 10,
    "min": 10,
    "name": "token",
    "pattern": "^[a-z0-9]{10}$",
    "presentable": false,
    "primaryKey": false,
    "required": true,
    "system": false,
    "type": "text"
  }))

  return app.save(collection)
})
