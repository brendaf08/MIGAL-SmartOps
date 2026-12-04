-- Migración V22: registro de la primera impresión de la guía de despacho.
-- La primera impresión de una guía es libre; las siguientes exigen una reimpresión con motivo en reimpresion_guia
-- (CU-06, flujo alternativo 1). Para distinguirlas, la guía conserva la fecha de la primera impresión y el usuario que
-- la registra, informados juntos u omitidos juntos. La impresión no modifica el estado de la guía ni el inventario.
-- Las guías con la salida confirmada o entregadas ya acompañaron a la mercadería y se consideran impresas en la fecha
-- de su salida. Las guías pendientes conservan una impresión libre, porque no existe constancia de que se imprimieran.

ALTER TABLE guia_despacho
    ADD COLUMN fecha_primera_impresion timestamptz,
    ADD COLUMN id_usuario_primera_impresion bigint;

ALTER TABLE guia_despacho ADD CONSTRAINT fk_guia_despacho_usuario_impresion FOREIGN KEY (id_usuario_primera_impresion)
    REFERENCES usuario (id_usuario) ON DELETE RESTRICT ON UPDATE RESTRICT;
CREATE INDEX ix_guia_despacho_id_usuario_primera_impresion ON guia_despacho (id_usuario_primera_impresion);

ALTER TABLE guia_despacho ADD CONSTRAINT ck_guia_despacho_primera_impresion CHECK (
    (fecha_primera_impresion IS NULL) = (id_usuario_primera_impresion IS NULL));

UPDATE guia_despacho
SET fecha_primera_impresion = fecha_salida_real,
    id_usuario_primera_impresion = id_usuario_responsable
WHERE estado IN ('salida_confirmada', 'entregada');
