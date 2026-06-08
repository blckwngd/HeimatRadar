/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_1217325658")

  // add field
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
      "booth",
      "empty",
      "🍴"
    ]
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_1217325658")

  // remove field
  collection.fields.removeById("select1704208859")

  return app.save(collection)
})
