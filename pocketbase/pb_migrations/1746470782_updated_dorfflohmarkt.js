/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_1217325658")

  // update field
  collection.fields.addAt(13, new Field({
    "hidden": false,
    "id": "select1704208859",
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
      "info",
      "parking",
      "toilet"
    ]
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_1217325658")

  // update field
  collection.fields.addAt(13, new Field({
    "hidden": false,
    "id": "select1704208859",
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
})
