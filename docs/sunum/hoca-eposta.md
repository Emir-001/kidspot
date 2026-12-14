# Hocaya e-posta taslağı (göndermeden önce oku ve düzenle)

> Taslaktır, gönderilmedi. Hitap için hocanın unvanını (ör. "Dr." / "dr inż.") ders sayfasından kontrol et. Ders kodunu / grup numaranı ve sunum tarihini köşeli parantezlere yaz.

---

**To:** Maciej Piernik
**Subject:** Internet Applications lab – KidSpot project: two questions before the presentation

Dear Dr. Piernik,

I am preparing the presentation of my project for Internet Applications – laboratory [group / day], KidSpot — the
family-friendly places app with a map and reviews that you approved earlier. Before the presentation on [date] I would
like to ask two short questions.

1. **AI coding assistants.** I used AI coding assistants for a significant part of the implementation. I have gone through
   the code and can explain every part of it, including the data access and concurrency handling. Is the use of such tools
   allowed for this project, and if so, how would you like me to disclose it — for example a short note in the README or a
   slide in the presentation?

2. **ORM with raw SQL for PostGIS.** All application data access goes through TypeORM (entities, repositories and the query
   builder), including transactions and pessimistic row locks. Raw SQL is used only where the ORM has no equivalent:
   PostGIS functions such as `ST_DWithin` and `ST_Distance` for the radius search, PostgreSQL full-text search, an advisory
   lock for a scheduled job, and the migration scripts. These raw fragments are used inside the query builder with bound
   parameters, and each one is marked in the code with a comment explaining why. Is this approach acceptable for the
   ORM requirement?

Thank you for your time. I would be glad to adjust anything before the presentation.

Kind regards,
Emir Kürşat Kurt
[student ID]
