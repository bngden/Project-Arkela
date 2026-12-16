'use strict';

exports.save = (db, body) =>
  db.query("INSERT INTO webhook_logs(provider,payload,signature_valid) VALUES('whatsapp',$1,true)", [JSON.stringify(body)]);
