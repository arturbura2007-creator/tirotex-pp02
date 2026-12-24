ALTER SEQUENCE "Job_id_seq" RESTART WITH 1048;
ALTER TABLE "Job" ADD CONSTRAINT job_volume
 CHECK (done BETWEEN 0 AND plan AND plan > 0 AND rate > 0);
CREATE UNIQUE INDEX one_open_job ON "Job" ("loomId")
 WHERE "loomId" IS NOT NULL AND done < plan;
ALTER TABLE "Material" ADD CONSTRAINT stock CHECK (grams >= 0);
ALTER TABLE "Receipt" ADD CONSTRAINT receipt_amount CHECK (grams > 0);
ALTER TABLE "Batch" ADD CONSTRAINT batch_amount
 CHECK (good >= 0 AND defect >= 0 AND good + defect > 0
 AND grams > 0 AND (defect = 0 OR length(trim(reason)) > 0));
CREATE INDEX batch_job ON "Batch" ("jobId");
CREATE INDEX job_due ON "Job" (due);
