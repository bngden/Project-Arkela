# Katalog Event Arkela

> Dihasilkan dari `packages/contracts/src/events.js`. Jika berbeda, **kode kontrak yang benar**.

Exchange `arkela.events` (topic) · routing key = nama event · queue per service `<key>.events` · DLQ `arkela.dlq`.

| Event | Penerbit | Pelanggan |
|---|---|---|
| `user.roles_changed` | identity | - |
| `user.deactivated` | identity | - |
| `auth.otp_requested` | identity | notification |
| `auth.magic_link_issued` | identity | notification |
| `tenant.created` | tenant | masterdata, notification |
| `tenant.status_changed` | tenant | identity |
| `branch.updated` | tenant | - |
| `settings.updated` | tenant | - |
| `tutor.status_changed` | masterdata | identity, scheduling |
| `student.created` | masterdata | - |
| `package.updated` | masterdata | - |
| `lead.converted` | contract | - |
| `contract.created` | contract | scheduling, billing, payroll |
| `contract.updated` | contract | scheduling, billing, payroll |
| `contract.cancelled` | contract | scheduling, billing |
| `contract.status_changed` | contract | - |
| `job_order.opened` | scheduling | notification |
| `job_order.filled` | scheduling | contract, notification |
| `schedule.confirmed` | scheduling | contract, notification |
| `session.generated` | scheduling | - |
| `session.rescheduled` | scheduling | attendance, notification |
| `session.cancelled` | scheduling | attendance, notification |
| `session.checked_in` | attendance | scheduling, notification |
| `session.checked_out` | attendance | - |
| `session.reported` | attendance | scheduling, billing, payroll, notification |
| `session.no_show` | attendance | scheduling |
| `attendance.disputed` | attendance | scheduling, billing, payroll |
| `attendance.resolved` | attendance | scheduling, billing, payroll |
| `invoice.issued` | billing | notification |
| `invoice.overdue` | billing | notification |
| `invoice.paid` | billing | contract, scheduling, notification |
| `payment.received` | billing | - |
| `quota.critical` | billing | notification |
| `quota.exhausted` | billing | contract, scheduling |
| `payroll.approved` | payroll | notification |
| `payroll.transferred` | payroll | - |
| `message.failed` | notification | - |
| `report.generated` | notification | - |

## Skema payload `data`

### `user.roles_changed`

| Field | Tipe |
|---|---|
| `user_id` | uuid |
| `roles` | string[] |
| `token_version` | number |

### `user.deactivated`

| Field | Tipe |
|---|---|
| `user_id` | uuid |
| `token_version` | number |

### `auth.otp_requested`

| Field | Tipe |
|---|---|
| `phone` | string |
| `code` | string |
| `expires_at` | datetime |

### `auth.magic_link_issued`

| Field | Tipe |
|---|---|
| `user_id` | uuid |
| `phone` | string |
| `url` | string |
| `expires_at` | datetime |

### `tenant.created`

| Field | Tipe |
|---|---|
| `tenant_id` | uuid |
| `slug` | string |
| `name` | string |
| `owner_user_id` | uuid | null |
| `owner_email` | string |
| `owner_phone` | string | null |
| `plan_code` | string |

### `tenant.status_changed`

| Field | Tipe |
|---|---|
| `tenant_id` | uuid |
| `from` | string |
| `to` | string |
| `reason` | string | null (opsional) |

### `branch.updated`

| Field | Tipe |
|---|---|
| `branch_id` | uuid |
| `code` | string |
| `latitude` | number | null |
| `longitude` | number | null |

### `settings.updated`

| Field | Tipe |
|---|---|
| `branch_id` | uuid | null |
| `keys` | string[] |

### `tutor.status_changed`

| Field | Tipe |
|---|---|
| `tutor_id` | uuid |
| `user_id` | uuid | null |
| `from` | string |
| `to` | string |

### `student.created`

| Field | Tipe |
|---|---|
| `student_id` | uuid |
| `family_id` | uuid |

### `package.updated`

| Field | Tipe |
|---|---|
| `package_id` | uuid |

### `lead.converted`

| Field | Tipe |
|---|---|
| `lead_id` | uuid |
| `family_id` | uuid |
| `student_ids` | uuid[] |

### `contract.created`

| Field | Tipe |
|---|---|
| `contract_id` | uuid |
| `code` | string |
| `branch_id` | uuid |
| `branch_code` | string |
| `family_id` | uuid |
| `student_ids` | uuid[] |
| `subject_ids` | uuid[] |
| `package_id` | uuid |
| `tutor_id` | uuid | null |
| `mode` | enum(home_visit|branch|online) |
| `is_trial` | boolean |
| `family_address_id` | uuid | null |
| `room_id` | uuid | null |
| `meeting_url` | string | null |
| `reference_point` | object | null |
| `session_duration_min` | number |
| `quota_total` | number |
| `price_per_session` | number |
| `tutor_fee_per_session` | number |
| `transport_fee` | number |
| `transport_billing` | enum(charge_parent|pay_tutor|both|none) |
| `registration_fee` | number |
| `schedule_type` | enum(fixed|tentative) |
| `schedule` | object[] |
| `schedule_preference` | string | null |
| `start_date` | string |
| `status` | string |

### `contract.updated`

| Field | Tipe |
|---|---|
| `contract_id` | uuid |
| `changes` | record |
| `effective_from` | string | null |

### `contract.cancelled`

| Field | Tipe |
|---|---|
| `contract_id` | uuid |
| `reason` | string |

### `contract.status_changed`

| Field | Tipe |
|---|---|
| `contract_id` | uuid |
| `from` | string |
| `to` | string |

### `job_order.opened`

| Field | Tipe |
|---|---|
| `job_order_id` | uuid |
| `code` | string |
| `contract_id` | uuid |
| `eligible_tutor_ids` | uuid[] |

### `job_order.filled`

| Field | Tipe |
|---|---|
| `job_order_id` | uuid |
| `code` | string |
| `contract_id` | uuid |
| `tutor_id` | uuid |
| `rejected_tutor_ids` | uuid[] |

### `schedule.confirmed`

| Field | Tipe |
|---|---|
| `contract_id` | uuid |
| `tutor_id` | uuid |
| `first_session_at` | datetime |
| `sessions_generated` | number |

### `session.generated`

| Field | Tipe |
|---|---|
| `contract_id` | uuid |
| `session_ids` | uuid[] |

### `session.rescheduled`

| Field | Tipe |
|---|---|
| `old_session_id` | uuid |
| `new_session_id` | uuid |
| `contract_id` | uuid |
| `new_starts_at` | datetime |
| `new_tutor_id` | uuid |

### `session.cancelled`

| Field | Tipe |
|---|---|
| `session_id` | uuid |
| `contract_id` | uuid |
| `cancelled_by` | enum(admin|parent|tutor|system) |
| `reason` | string |

### `session.checked_in`

| Field | Tipe |
|---|---|
| `session_id` | uuid |
| `contract_id` | uuid |
| `tutor_id` | uuid |
| `mode` | enum(home_visit|branch|online) |
| `checked_in_at` | datetime |
| `anomaly_flags` | string[] |

### `session.checked_out`

| Field | Tipe |
|---|---|
| `session_id` | uuid |
| `checked_out_at` | datetime |
| `actual_duration_min` | number |

### `session.reported`

| Field | Tipe |
|---|---|
| `session_id` | uuid |
| `contract_id` | uuid |
| `tutor_id` | uuid |
| `branch_id` | uuid |
| `mode` | enum(home_visit|branch|online) |
| `is_substitution` | boolean |
| `starts_at` | datetime |
| `actual_duration_min` | number |
| `reported_at` | datetime |
| `students` | object[] |

### `session.no_show`

| Field | Tipe |
|---|---|
| `session_id` | uuid |
| `contract_id` | uuid |
| `tutor_id` | uuid |

### `attendance.disputed`

| Field | Tipe |
|---|---|
| `session_id` | uuid |
| `contract_id` | uuid |
| `tutor_id` | uuid |
| `student_ids` | uuid[] |
| `reason` | string |

### `attendance.resolved`

| Field | Tipe |
|---|---|
| `session_id` | uuid |
| `contract_id` | uuid |
| `tutor_id` | uuid |
| `decision` | enum(approved|cancelled) |

### `invoice.issued`

| Field | Tipe |
|---|---|
| `invoice_id` | uuid |
| `number` | string |
| `family_id` | uuid |
| `contract_id` | uuid | null |
| `total` | number |
| `due_date` | string |
| `pay_url` | string | null |

### `invoice.overdue`

| Field | Tipe |
|---|---|
| `invoice_id` | uuid |
| `number` | string |
| `family_id` | uuid |
| `days_overdue` | number |

### `invoice.paid`

| Field | Tipe |
|---|---|
| `invoice_id` | uuid |
| `number` | string |
| `family_id` | uuid |
| `contract_id` | uuid | null |
| `student_ids` | uuid[] |
| `quota_added` | number |
| `receipt_id` | uuid | null |

### `payment.received`

| Field | Tipe |
|---|---|
| `payment_id` | uuid |
| `invoice_id` | uuid |
| `amount` | number |
| `method` | enum(manual_transfer|midtrans) |

### `quota.critical`

| Field | Tipe |
|---|---|
| `contract_id` | uuid |
| `student_id` | uuid |
| `balance` | number |
| `threshold` | number |

### `quota.exhausted`

| Field | Tipe |
|---|---|
| `contract_id` | uuid |
| `student_id` | uuid |
| `balance` | number |
| `unpaid_invoice_id` | uuid | null |

### `payroll.approved`

| Field | Tipe |
|---|---|
| `period_id` | uuid |
| `payroll_ids` | uuid[] |
| `tutor_ids` | uuid[] |

### `payroll.transferred`

| Field | Tipe |
|---|---|
| `period_id` | uuid |
| `payroll_ids` | uuid[] |

### `message.failed`

| Field | Tipe |
|---|---|
| `message_id` | uuid |
| `notification_code` | string |
| `channel` | string |
| `error` | string |

### `report.generated`

| Field | Tipe |
|---|---|
| `report_id` | uuid |
| `report_type` | string |
| `period` | string |

