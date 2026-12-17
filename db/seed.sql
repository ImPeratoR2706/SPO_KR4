INSERT INTO users (full_name, email, password_hash, role) VALUES
('Алексей Смирнов',   'resident@smarthome.demo', 'pbkdf2_sha256$200000$5773eb20ddff102906ce2b8fb55e123d$188aba406d183d7eaf8df4771ac9499b618ba483b14fe86175bc8bb03734376d', 'resident'),
('Мария Смирнова',    'maria@smarthome.demo',    'pbkdf2_sha256$200000$5773eb20ddff102906ce2b8fb55e123d$188aba406d183d7eaf8df4771ac9499b618ba483b14fe86175bc8bb03734376d', 'resident'),
('Администратор',     'admin@smarthome.demo',    'pbkdf2_sha256$200000$5773eb20ddff102906ce2b8fb55e123d$188aba406d183d7eaf8df4771ac9499b618ba483b14fe86175bc8bb03734376d', 'admin');

INSERT INTO rooms (slug, name, icon, plan_x, plan_y, plan_w, plan_h, sort_order) VALUES
('living',   'Гостиная',  'sofa',    320,   0, 400, 330, 1),
('kitchen',  'Кухня',     'kitchen', 720,   0, 280, 330, 2),
('bedroom',  'Спальня',   'bed',       0,   0, 320, 330, 3),
('office',   'Кабинет',   'desk',    550, 330, 450, 290, 4),
('hallway',  'Прихожая',  'door',    230, 330, 320, 290, 5),
('bathroom', 'Ванная',    'bath',      0, 330, 230, 290, 6);

INSERT INTO devices (room_id, name, type, power_w, state) VALUES
((SELECT id FROM rooms WHERE slug = 'living'),   'Люстра',               'light',      60,   '{"on": true,  "brightness": 80,  "color_temp": 4000}'),
((SELECT id FROM rooms WHERE slug = 'living'),   'LED-подсветка',        'light',      15,   '{"on": true,  "brightness": 60,  "color_temp": 3000, "rgb": true, "color": "#7c5cff"}'),
((SELECT id FROM rooms WHERE slug = 'living'),   'Климат в гостиной',    'thermostat', 900,  '{"current": 22.6, "target": 22.5, "mode": "auto", "humidity": 41}'),
((SELECT id FROM rooms WHERE slug = 'living'),   'Шторы в гостиной',     'curtains',   30,   '{"position": 100}'),
((SELECT id FROM rooms WHERE slug = 'living'),   'Телевизор',            'tv',         120,  '{"on": false, "volume": 25, "source": "Smart TV"}'),
((SELECT id FROM rooms WHERE slug = 'living'),   'Умная колонка',        'speaker',    12,   '{"playing": false, "volume": 40, "station": "Lo-Fi Beats"}'),
((SELECT id FROM rooms WHERE slug = 'living'),   'Очиститель воздуха',   'purifier',   35,   '{"on": true, "mode": "auto", "aqi": 38}'),

((SELECT id FROM rooms WHERE slug = 'kitchen'),  'Свет на кухне',        'light',      45,   '{"on": true,  "brightness": 90,  "color_temp": 4500}'),
((SELECT id FROM rooms WHERE slug = 'kitchen'),  'Подсветка столешницы', 'light',      12,   '{"on": false, "brightness": 100, "color_temp": 4000}'),
((SELECT id FROM rooms WHERE slug = 'kitchen'),  'Климат на кухне',      'thermostat', 900,  '{"current": 23.1, "target": 22.0, "mode": "auto", "humidity": 48}'),
((SELECT id FROM rooms WHERE slug = 'kitchen'),  'Шторы на кухне',       'curtains',   30,   '{"position": 100}'),
((SELECT id FROM rooms WHERE slug = 'kitchen'),  'Умный чайник',         'kettle',     2000, '{"on": false, "temperature": 24, "target": 100}'),
((SELECT id FROM rooms WHERE slug = 'kitchen'),  'Водоснабжение',        'water',      3,    '{"valve_open": true, "leak": false}'),

((SELECT id FROM rooms WHERE slug = 'bedroom'),  'Потолочный свет',      'light',      40,   '{"on": false, "brightness": 70,  "color_temp": 3500}'),
((SELECT id FROM rooms WHERE slug = 'bedroom'),  'Ночник',               'light',      6,    '{"on": false, "brightness": 20,  "color_temp": 2700, "rgb": true, "color": "#ffb36b"}'),
((SELECT id FROM rooms WHERE slug = 'bedroom'),  'Климат в спальне',     'thermostat', 900,  '{"current": 21.4, "target": 21.0, "mode": "auto", "humidity": 44}'),
((SELECT id FROM rooms WHERE slug = 'bedroom'),  'Шторы в спальне',      'curtains',   30,   '{"position": 0}'),

((SELECT id FROM rooms WHERE slug = 'office'),   'Настольная лампа',     'light',      10,   '{"on": true,  "brightness": 75,  "color_temp": 5000}'),
((SELECT id FROM rooms WHERE slug = 'office'),   'Свет в кабинете',      'light',      35,   '{"on": false, "brightness": 80,  "color_temp": 4500}'),
((SELECT id FROM rooms WHERE slug = 'office'),   'Климат в кабинете',    'thermostat', 900,  '{"current": 21.9, "target": 22.0, "mode": "auto", "humidity": 43}'),
((SELECT id FROM rooms WHERE slug = 'office'),   'Розетка компьютера',   'socket',     250,  '{"on": true}'),

((SELECT id FROM rooms WHERE slug = 'hallway'),  'Свет в прихожей',      'light',      20,   '{"on": false, "brightness": 60,  "color_temp": 4000}'),
((SELECT id FROM rooms WHERE slug = 'hallway'),  'Входная дверь',        'lock',       2,    '{"locked": true}'),
((SELECT id FROM rooms WHERE slug = 'hallway'),  'Сигнализация',         'alarm',      5,    '{"mode": "off", "triggered": false}'),
((SELECT id FROM rooms WHERE slug = 'hallway'),  'Робот-пылесос',        'vacuum',     40,   '{"status": "docked", "battery": 100, "progress": 0}'),

((SELECT id FROM rooms WHERE slug = 'bathroom'), 'Свет в ванной',        'light',      25,   '{"on": false, "brightness": 100, "color_temp": 5000}'),
((SELECT id FROM rooms WHERE slug = 'bathroom'), 'Тёплый пол',           'thermostat', 600,  '{"current": 26.0, "target": 27.0, "mode": "heat", "humidity": 62}'),
((SELECT id FROM rooms WHERE slug = 'bathroom'), 'Стиральная машина',    'washer',     1800, '{"status": "idle", "program": "Хлопок", "remaining": 0}');

INSERT INTO scenes (name, icon, description, color, sort_order, actions) VALUES
('Доброе утро', 'sunrise', 'Шторы открываются, мягкий свет в спальне, чайник закипает', '#f5a524', 1,
 '[{"target": {"type": "curtains", "room": "*"}, "state": {"position": 100}},
   {"target": {"type": "light", "room": "bedroom", "name": "Потолочный свет"}, "state": {"on": true, "brightness": 60, "color_temp": 4500}},
   {"target": {"type": "kettle", "room": "*"}, "state": {"on": true, "target": 100}},
   {"target": {"type": "thermostat", "room": "*"}, "state": {"target": 22}},
   {"target": {"type": "alarm", "room": "*"}, "state": {"mode": "off"}}]'),
('Ухожу из дома', 'leave', 'Всё выключается, дверь закрывается, охрана включается, пылесос начинает уборку', '#ff5d7a', 2,
 '[{"target": {"type": "light", "room": "*"}, "state": {"on": false}},
   {"target": {"type": "tv", "room": "*"}, "state": {"on": false}},
   {"target": {"type": "speaker", "room": "*"}, "state": {"playing": false}},
   {"target": {"type": "kettle", "room": "*"}, "state": {"on": false}},
   {"target": {"type": "thermostat", "room": "*"}, "state": {"target": 18}},
   {"target": {"type": "lock", "room": "*"}, "state": {"locked": true}},
   {"target": {"type": "alarm", "room": "*"}, "state": {"mode": "away"}},
   {"target": {"type": "vacuum", "room": "*"}, "state": {"status": "cleaning"}}]'),
('Кино', 'film', 'Приглушённый свет, фиолетовая подсветка, шторы закрыты, телевизор включён', '#7c5cff', 3,
 '[{"target": {"type": "light", "room": "living", "name": "Люстра"}, "state": {"on": false}},
   {"target": {"type": "light", "room": "living", "name": "LED-подсветка"}, "state": {"on": true, "brightness": 30, "color": "#6a3df0"}},
   {"target": {"type": "curtains", "room": "living"}, "state": {"position": 0}},
   {"target": {"type": "tv", "room": "living"}, "state": {"on": true, "source": "Кинотеатр"}},
   {"target": {"type": "speaker", "room": "living"}, "state": {"playing": false}}]'),
('Вечеринка', 'party', 'Яркая розовая подсветка, музыка погромче, тёплый свет люстры', '#ff3d9a', 4,
 '[{"target": {"type": "light", "room": "living", "name": "LED-подсветка"}, "state": {"on": true, "brightness": 100, "color": "#ff3d9a"}},
   {"target": {"type": "light", "room": "living", "name": "Люстра"}, "state": {"on": true, "brightness": 40, "color_temp": 2700}},
   {"target": {"type": "speaker", "room": "living"}, "state": {"playing": true, "volume": 70, "station": "Party Hits"}},
   {"target": {"type": "tv", "room": "living"}, "state": {"on": false}}]'),
('Я дома', 'home', 'Охрана снимается, свет в прихожей и гостиной, комфортная температура', '#2ed3a5', 5,
 '[{"target": {"type": "alarm", "room": "*"}, "state": {"mode": "off"}},
   {"target": {"type": "light", "room": "hallway"}, "state": {"on": true, "brightness": 70}},
   {"target": {"type": "light", "room": "living", "name": "Люстра"}, "state": {"on": true, "brightness": 80, "color_temp": 3500}},
   {"target": {"type": "thermostat", "room": "*"}, "state": {"target": 22}},
   {"target": {"type": "purifier", "room": "*"}, "state": {"on": true}}]'),
('Спокойной ночи', 'moon', 'Свет гаснет, ночник на 10%, шторы закрыты, дверь заперта, ночная охрана', '#4f7cff', 6,
 '[{"target": {"type": "light", "room": "*"}, "state": {"on": false}},
   {"target": {"type": "light", "room": "bedroom", "name": "Ночник"}, "state": {"on": true, "brightness": 10}},
   {"target": {"type": "curtains", "room": "*"}, "state": {"position": 0}},
   {"target": {"type": "tv", "room": "*"}, "state": {"on": false}},
   {"target": {"type": "lock", "room": "*"}, "state": {"locked": true}},
   {"target": {"type": "alarm", "room": "*"}, "state": {"mode": "home"}},
   {"target": {"type": "thermostat", "room": "bedroom"}, "state": {"target": 20}}]');

INSERT INTO automations (name, run_at, target, state, created_by) VALUES
('Утренний прогрев',             '06:30', '{"type": "thermostat", "room": "*"}',                                 '{"target": 22}',                                  1),
('Открыть шторы в спальне',      '06:45', '{"type": "curtains", "room": "bedroom"}',                             '{"position": 100}',                               1),
('Мягкий свет в спальне',        '07:00', '{"type": "light", "room": "bedroom", "name": "Потолочный свет"}',     '{"on": true, "brightness": 50}',                  1),
('Снять ночную охрану',          '07:00', '{"type": "alarm", "room": "*"}',                                      '{"mode": "off"}',                                 1),
('Вскипятить чайник',            '07:05', '{"type": "kettle", "room": "*"}',                                     '{"on": true, "target": 100}',                     1),
('Открыть остальные шторы',      '07:30', '{"type": "curtains", "room": "*"}',                                   '{"position": 100}',                               1),
('Выключить свет после завтрака','08:30', '{"type": "light", "room": "*"}',                                      '{"on": false}',                                   1),
('Уборка пылесосом',             '11:00', '{"type": "vacuum", "room": "*"}',                                     '{"status": "cleaning"}',                          1),
('Вечерний свет в гостиной',     '18:00', '{"type": "light", "room": "living", "name": "Люстра"}',               '{"on": true, "brightness": 70}',                  1),
('Свет на кухне к ужину',        '18:30', '{"type": "light", "room": "kitchen", "name": "Свет на кухне"}',       '{"on": true, "brightness": 90}',                  1),
('Закрыть шторы',                '19:30', '{"type": "curtains", "room": "*"}',                                   '{"position": 0}',                                 1),
('Уютная подсветка',             '20:00', '{"type": "light", "room": "living", "name": "LED-подсветка"}',        '{"on": true, "brightness": 50}',                  1),
('Выключить весь свет',          '23:00', '{"type": "light", "room": "*"}',                                      '{"on": false}',                                   1),
('Включить ночник',              '23:01', '{"type": "light", "room": "bedroom", "name": "Ночник"}',              '{"on": true, "brightness": 10}',                  1),
('Запереть входную дверь',       '23:05', '{"type": "lock", "room": "*"}',                                       '{"locked": true}',                                1),
('Ночная охрана',                '23:06', '{"type": "alarm", "room": "*"}',                                      '{"mode": "home"}',                                1),
('Ночная температура',           '23:10', '{"type": "thermostat", "room": "*"}',                                 '{"target": 20}',                                  1),
('Выключить ночник',             '00:30', '{"type": "light", "room": "bedroom", "name": "Ночник"}',              '{"on": false}',                                   1);

INSERT INTO events (created_at, user_id, kind, source, message) VALUES
(now() - interval '3 hours',  NULL, 'info',    'system',     'Система умного дома запущена'),
(now() - interval '2 hours',  1,    'success', 'scene',      'Сценарий «Я дома» запущен'),
(now() - interval '90 minutes', NULL, 'success', 'system',   'Робот-пылесос завершил уборку и вернулся на базу'),
(now() - interval '40 minutes', 1,  'info',    'user',       'Люстра (Гостиная): включено, яркость 80%');

INSERT INTO settings (key, value) VALUES
('tariff', '6.5'),
('energy_plan', '{"daily_kwh": 12}');

INSERT INTO energy_log (hour_start, device_id, wh)
SELECT h.ts, d.id, round(GREATEST(0, CASE d.type
    WHEN 'light' THEN CASE WHEN extract(hour FROM h.ts) BETWEEN 7 AND 8 OR extract(hour FROM h.ts) BETWEEN 18 AND 23
                           THEN d.power_w * (0.45 + random() * 0.45) ELSE d.power_w * random() * 0.06 END
    WHEN 'thermostat' THEN d.power_w * (0.03 + random() * 0.05 + CASE WHEN extract(hour FROM h.ts) BETWEEN 5 AND 8 THEN 0.09 ELSE 0 END
                                        + CASE WHEN extract(hour FROM h.ts) BETWEEN 17 AND 21 THEN 0.04 ELSE 0 END)
    WHEN 'kettle' THEN CASE WHEN extract(hour FROM h.ts) IN (7, 13, 19, 21) AND random() < 0.85 THEN d.power_w * (0.035 + random() * 0.035) ELSE 0 END
    WHEN 'washer' THEN CASE WHEN extract(hour FROM h.ts) IN (10, 11) AND extract(dow FROM h.ts) IN (0, 3, 6) THEN d.power_w * (0.35 + random() * 0.3) ELSE 0 END
    WHEN 'vacuum' THEN CASE WHEN extract(hour FROM h.ts) = 11 THEN d.power_w * 0.8 WHEN extract(hour FROM h.ts) = 12 THEN d.power_w * 0.5 ELSE 0 END
    WHEN 'tv' THEN CASE WHEN extract(hour FROM h.ts) BETWEEN 19 AND 23 THEN d.power_w * (0.4 + random() * 0.6) ELSE d.power_w * 0.01 END
    WHEN 'socket' THEN CASE WHEN extract(hour FROM h.ts) BETWEEN 9 AND 23 AND extract(dow FROM h.ts) BETWEEN 1 AND 5 THEN d.power_w * (0.45 + random() * 0.5)
                            WHEN extract(hour FROM h.ts) BETWEEN 12 AND 23 THEN d.power_w * (0.2 + random() * 0.4) ELSE d.power_w * 0.04 END
    WHEN 'purifier' THEN d.power_w * (0.5 + random() * 0.5)
    WHEN 'speaker' THEN CASE WHEN extract(hour FROM h.ts) BETWEEN 18 AND 22 THEN d.power_w * random() ELSE 2 END
    WHEN 'curtains' THEN d.power_w * 0.01
    ELSE d.power_w END)::numeric, 3)
FROM generate_series(date_trunc('hour', now()) - interval '30 days', date_trunc('hour', now()) - interval '1 hour', interval '1 hour') AS h(ts)
CROSS JOIN devices d;

INSERT INTO climate_readings (ts, device_id, temperature, humidity, target)
SELECT t.ts, d.id,
       round(((CASE WHEN d.name = 'Тёплый пол'
                    THEN 26.4 + 0.5 * sin(extract(epoch FROM t.ts) / 3600 / 2)
                    ELSE 21.1 + (d.id % 3) * 0.3 + 0.9 * sin(2 * pi() * ((extract(hour FROM t.ts) + extract(minute FROM t.ts) / 60) - 10) / 24)
               END) * (1 - w.k) + (CASE WHEN d.state->>'mode' = 'off' THEN (d.state->>'current')::numeric ELSE (d.state->>'target')::numeric END) * w.k + (random() - 0.5) * 0.16)::numeric, 1),
       round((44 + 4 * sin(extract(epoch FROM t.ts) / 3600 / 5 + d.id)) * (1 - w.k) + (d.state->>'humidity')::numeric * w.k + (random() - 0.5) * 1.5)::int,
       CASE WHEN d.name = 'Тёплый пол' THEN 27
            WHEN extract(hour FROM t.ts) >= 7 AND extract(hour FROM t.ts) < 23 THEN 22 ELSE 20 END
FROM generate_series(now() - interval '48 hours', now() - interval '5 minutes', interval '10 minutes') AS t(ts)
CROSS JOIN devices d
CROSS JOIN LATERAL (SELECT greatest(0, 1 - extract(epoch FROM now() - t.ts) / 10800)::numeric AS k) AS w
WHERE d.type = 'thermostat';
