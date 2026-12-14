'use strict';

exports.save = (c, args) =>
  c.query(
    `INSERT INTO report_snapshots(tenant_id,report_type,period,branch_id,data,incomplete_sources) VALUES($1,'operational',$2,$3,$4,$5) ON CONFLICT(tenant_id,report_type,period,branch_id) DO UPDATE SET data=excluded.data,incomplete_sources=excluded.incomplete_sources,generated_at=now()`,
    args,
  );
