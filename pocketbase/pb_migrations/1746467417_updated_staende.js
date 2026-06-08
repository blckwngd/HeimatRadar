/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_2065324919")

  // update collection data
  unmarshal({
    "viewQuery": "SELECT id, strasse, hausnummer, angebot, anzahl, koordinaten, icon FROM dorfflohmarkt WHERE verifiziert=TRUE"
  }, collection)

  // remove field
  collection.fields.removeById("_clone_QdLN")

  // remove field
  collection.fields.removeById("_clone_j4ch")

  // remove field
  collection.fields.removeById("_clone_v0LB")

  // remove field
  collection.fields.removeById("_clone_AWb5")

  // remove field
  collection.fields.removeById("_clone_UO2q")

  // add field
  collection.fields.addAt(1, new Field({
    "autogeneratePattern": "",
    "hidden": false,
    "id": "_clone_g5EH",
    "max": 100,
    "min": 1,
    "name": "strasse",
    "pattern": "",
    "presentable": false,
    "primaryKey": false,
    "required": true,
    "system": false,
    "type": "text"
  }))

  // add field
  collection.fields.addAt(2, new Field({
    "autogeneratePattern": "",
    "hidden": false,
    "id": "_clone_BhML",
    "max": 20,
    "min": 1,
    "name": "hausnummer",
    "pattern": "",
    "presentable": false,
    "primaryKey": false,
    "required": true,
    "system": false,
    "type": "text"
  }))

  // add field
  collection.fields.addAt(3, new Field({
    "autogeneratePattern": "",
    "hidden": false,
    "id": "_clone_fCoa",
    "max": 200,
    "min": 0,
    "name": "angebot",
    "pattern": "",
    "presentable": false,
    "primaryKey": false,
    "required": false,
    "system": false,
    "type": "text"
  }))

  // add field
  collection.fields.addAt(4, new Field({
    "hidden": false,
    "id": "_clone_snKr",
    "max": 10,
    "min": 1,
    "name": "anzahl",
    "onlyInt": true,
    "presentable": false,
    "required": true,
    "system": false,
    "type": "number"
  }))

  // add field
  collection.fields.addAt(5, new Field({
    "hidden": false,
    "id": "_clone_yhyV",
    "maxSize": 0,
    "name": "koordinaten",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "json"
  }))

  // add field
  collection.fields.addAt(6, new Field({
    "hidden": false,
    "id": "_clone_LVoE",
    "maxSelect": 1,
    "name": "icon",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "select",
    "values": [
      "store",
      "cart",
      "food",
      "coffee",
      "glass",
      "info",
      "parking",
      "toilet"
    ]
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_2065324919")

  // update collection data
  unmarshal({
    "viewQuery": "SELECT id, strasse, hausnummer, angebot, anzahl, koordinaten FROM dorfflohmarkt WHERE verifiziert=TRUE"
  }, collection)

  // add field
  collection.fields.addAt(1, new Field({
    "autogeneratePattern": "",
    "hidden": false,
    "id": "_clone_QdLN",
    "max": 100,
    "min": 1,
    "name": "strasse",
    "pattern": "",
    "presentable": false,
    "primaryKey": false,
    "required": true,
    "system": false,
    "type": "text"
  }))

  // add field
  collection.fields.addAt(2, new Field({
    "autogeneratePattern": "",
    "hidden": false,
    "id": "_clone_j4ch",
    "max": 20,
    "min": 1,
    "name": "hausnummer",
    "pattern": "",
    "presentable": false,
    "primaryKey": false,
    "required": true,
    "system": false,
    "type": "text"
  }))

  // add field
  collection.fields.addAt(3, new Field({
    "autogeneratePattern": "",
    "hidden": false,
    "id": "_clone_v0LB",
    "max": 200,
    "min": 0,
    "name": "angebot",
    "pattern": "",
    "presentable": false,
    "primaryKey": false,
    "required": false,
    "system": false,
    "type": "text"
  }))

  // add field
  collection.fields.addAt(4, new Field({
    "hidden": false,
    "id": "_clone_AWb5",
    "max": 10,
    "min": 1,
    "name": "anzahl",
    "onlyInt": true,
    "presentable": false,
    "required": true,
    "system": false,
    "type": "number"
  }))

  // add field
  collection.fields.addAt(5, new Field({
    "hidden": false,
    "id": "_clone_UO2q",
    "maxSize": 0,
    "name": "koordinaten",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "json"
  }))

  // remove field
  collection.fields.removeById("_clone_g5EH")

  // remove field
  collection.fields.removeById("_clone_BhML")

  // remove field
  collection.fields.removeById("_clone_fCoa")

  // remove field
  collection.fields.removeById("_clone_snKr")

  // remove field
  collection.fields.removeById("_clone_yhyV")

  // remove field
  collection.fields.removeById("_clone_LVoE")

  return app.save(collection)
})
