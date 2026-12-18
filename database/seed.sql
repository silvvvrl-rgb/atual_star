-- Star Auto Center - dados iniciais (todos editáveis depois pelo painel). Seguro repetir: não sobrescreve.
SET NAMES utf8mb4;

INSERT IGNORE INTO content (ckey, cvalue) VALUES
('company_name', 'Star Auto Center'),
('hero_title', 'Cuidado de especialista para o seu carro'),
('hero_subtitle', 'Diagnóstico preciso, peças de qualidade e transparência em cada etapa.'),
('about_title', 'Sobre a Star Auto Center'),
('about_text', 'Edite este texto no painel do proprietário.'),
('phone', ''), ('whatsapp', ''), ('email', ''), ('address', ''), ('map_embed_url', ''), ('instagram', ''),
('setting.slot_minutes', '60'), ('setting.capacity', '1'),
('setting.min_advance_hours', '2'), ('setting.max_days_ahead', '60');

INSERT IGNORE INTO business_hours (weekday, open_time, close_time, closed) VALUES
(0, '08:00', '18:00', 1), (1, '08:00', '18:00', 0), (2, '08:00', '18:00', 0), (3, '08:00', '18:00', 0),
(4, '08:00', '18:00', 0), (5, '08:00', '18:00', 0), (6, '08:00', '12:00', 0);
-- Os serviços de exemplo são criados pelo app na primeira execução, se a tabela estiver vazia.
-- O usuário do proprietário também é criado pelo app (a senha vem da variável ADMIN_PASSWORD, nunca de arquivo SQL).
