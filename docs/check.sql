-- Поиск расхождений между плановым учётом и фактическими партиями
SELECT j.id, j.done, COALESCE(SUM(b.good), 0) AS actual
FROM "Job" j LEFT JOIN "Batch" b ON b."jobId" = j.id
GROUP BY j.id, j.done
HAVING j.done <> COALESCE(SUM(b.good), 0);

-- Контрольное уравнение склада
WITH incoming AS (
  SELECT "materialId" AS id, SUM(grams) AS received
  FROM "Receipt" GROUP BY "materialId"
), used AS (
  SELECT j."materialId" AS id, SUM(b.grams) AS spent
  FROM "Batch" b JOIN "Job" j ON b."jobId" = j.id
  GROUP BY j."materialId"
)
SELECT m.name, COALESCE(i.received,0) AS received,
       COALESCE(u.spent,0) AS spent, m.grams,
       COALESCE(i.received,0)-COALESCE(u.spent,0)-m.grams AS delta
FROM "Material" m LEFT JOIN incoming i USING(id)
LEFT JOIN used u USING(id) ORDER BY m.id;
