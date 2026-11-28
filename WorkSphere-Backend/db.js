
const { MongoClient } = require("mongodb");
const uri = process.env.MONGODB_URI;
const client = new MongoClient(uri, { useNewUrlParser: true, useUnifiedTopology: true });

let db;
async function connect() {
  if (db) return db;
  await client.connect();
  db = client.db(); // default DB from URI
  return db;
}
module.exports = { connect };
