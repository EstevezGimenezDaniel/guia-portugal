// Datos base de la guía. Coordenadas comprobadas con OpenStreetMap (dic. 2026).
const ZONES = {
  lisboa:  { name: 'Lisboa',  c: [38.7139, -9.1394], z: 14, car: false,
    how: 'Metro, tranvía, autobús y elevadores (Carris). Paga con tarjeta bancaria contactless o con la tarjeta navegante. El coche, mejor aparcado.' },
  belem:   { name: 'Belém',   c: [38.6960, -9.2050], z: 15, car: false,
    how: 'Barrio de Lisboa. Tranvía 15E desde Praça da Figueira / Praça do Comércio, o tren CP desde Cais do Sodré (estación Belém, ~7 min).' },
  sintra:  { name: 'Sintra',  c: [38.7950, -9.3950], z: 14, car: false,
    how: 'Tren CP desde Rossio (~40 min). Allí, bus 434 hacia Pena / Castelo dos Mouros. El coche particular está muy restringido en el centro y no sube a Pena: si vais en coche, aparcad en los parques periféricos.' },
  cascais: { name: 'Cascais', c: [38.6970, -9.4210], z: 14, car: true,
    how: 'Tren CP desde Cais do Sodré (~40 min por la costa). En coche es fácil y permite seguir a Guincho y Cabo da Roca.' },
  obidos:  { name: 'Óbidos y Buddha Eden', c: [39.3200, -9.1500], z: 11, car: true,
    how: 'En coche (~1 h desde Lisboa por la A8, de peaje). Buddha Eden (Bombarral) está a unos 15 min de Óbidos: juntadlos el mismo día.' },
  nazare:  { name: 'Nazaré',  c: [39.6020, -9.0780], z: 14, car: true,
    how: 'En coche (~1 h 15 desde Lisboa por la A8; ~40 min desde Óbidos). El ascensor une la playa con el Sítio (mirador).' },
  agueda:  { name: 'Águeda',  c: [40.5730, -8.4470], z: 15, car: true,
    how: 'En coche (~2 h 30 desde Lisboa por la A1; ~1 h 45 desde Nazaré, aprox.). Encaja como parada en un día hacia el norte.' },
};

const CATS = {
  ver:   { name: 'Ver',        icon: '🏛️' },
  mirador:{ name: 'Mirador',   icon: '🌅' },
  comer: { name: 'Comer',      icon: '🍽️' },
  cafe:  { name: 'Café/dulce', icon: '☕' },
  playa: { name: 'Playa/costa',icon: '🌊' },
  trans: { name: 'Transporte', icon: '🚉' },
  mio:   { name: 'Guardado',   icon: '⭐' },
};

// id, nombre, zona, categoría, lat, lng, consejo, minutos de visita aprox.
const SEED = [
  ['pcomercio','Praça do Comércio','lisboa','ver',38.70772,-9.13652,'Gran plaza junto al río. Punto de partida natural de la Baixa.',30],
  ['augusta','Arco da Rua Augusta','lisboa','ver',38.70844,-9.13682,'Se puede subir al mirador del arco (de pago).',30],
  ['castelo','Castelo de São Jorge','lisboa','ver',38.71393,-9.13348,'Sube en tranvía 28 o bus 737. Mejor a primera hora.',90],
  ['se','Sé de Lisboa (catedral)','lisboa','ver',38.70982,-9.13280,'De camino entre la Baixa y Alfama.',30],
  ['stluzia','Miradouro de Santa Luzia','lisboa','mirador',38.71174,-9.13013,'Vistas de Alfama y el río. Parada del tranvía 28.',20],
  ['graca','Miradouro da Graça','lisboa','mirador',38.71637,-9.13157,'Atardecer con terraza.',20],
  ['smonte','Miradouro da Senhora do Monte','lisboa','mirador',38.71908,-9.13291,'El mirador más alto: vistas al castillo.',20],
  ['ladra','Feira da Ladra','lisboa','ver',38.71539,-9.12593,'Mercadillo: martes y sábados por la mañana (comprobar).',45],
  ['moniz','Martim Moniz (inicio tranvía 28)','lisboa','trans',38.71750,-9.13579,'Coger aquí el 28 para ir sentado. En contactless sale más caro que con pase.',10],
  ['sjusta','Elevador de Santa Justa','lisboa','ver',38.71212,-9.13938,'Mucha cola. Al mirador superior se llega gratis a pie desde el Largo do Carmo.',20],
  ['spedro','Miradouro de São Pedro de Alcântara','lisboa','mirador',38.71546,-9.14404,'En Bairro Alto. Bueno al atardecer.',20],
  ['timeout','Time Out Market','lisboa','comer',38.70709,-9.14590,'Junto a Cais do Sodré: comida variada.',60],
  ['lxf','LX Factory','lisboa','ver',38.70260,-9.17866,'Tiendas y restaurantes. De camino a Belém (tranvía 15E).',60],
  ['gulbenkian','Museu Calouste Gulbenkian','lisboa','ver',38.73782,-9.15351,'Museo y jardín. Metro São Sebastião.',90],
  ['oceanario','Oceanário de Lisboa','lisboa','ver',38.76352,-9.09372,'Parque das Nações. Metro Oriente (línea roja).',120],
  ['rossio','Estación del Rossio (trenes a Sintra)','lisboa','trans',38.71400,-9.14080,'Trenes CP a Sintra.',5],
  ['caissodre','Estación Cais do Sodré (trenes a Cascais)','lisboa','trans',38.70600,-9.14560,'Trenes CP a Belém y Cascais. Ferry a Cacilhas.',5],

  ['torre','Torre de Belém','belem','ver',38.69159,-9.21593,'Entrada con cola. Las fotos desde fuera ya merecen la pena.',45],
  ['jeronimos','Mosteiro dos Jerónimos','belem','ver',38.69775,-9.20559,'El claustro es lo mejor. Comprad entrada con antelación.',75],
  ['padrao','Padrão dos Descobrimentos','belem','ver',38.69361,-9.20570,'Rosa de los vientos en el suelo. Mirador arriba.',30],
  ['pasteis','Pastéis de Belém','belem','cafe',38.69748,-9.20332,'Si hay cola para llevar, mirad dentro: suele haber mesas.',30],
  ['maat','MAAT','belem','ver',38.69593,-9.19362,'Su cubierta es un mirador gratuito sobre el río.',45],

  ['pena','Palácio Nacional da Pena','sintra','ver',38.78757,-9.39056,'Entrada al palacio con hora fija: compradla online en bilheteira.parquesdesintra.pt.',150],
  ['mouros','Castelo dos Mouros','sintra','ver',38.79241,-9.38867,'Muy cerca de Pena. Vistas espectaculares.',75],
  ['regaleira','Quinta da Regaleira','sintra','ver',38.79511,-9.39620,'El pozo iniciático. A pie desde el centro.',90],
  ['pnsintra','Palácio Nacional de Sintra','sintra','ver',38.79777,-9.39083,'En el centro histórico.',60],
  ['monserrate','Palácio de Monserrate','sintra','ver',38.79423,-9.42065,'Jardines preciosos, menos gente.',90],
  ['roca','Cabo da Roca','sintra','playa',38.78090,-9.49942,'Punto más occidental de Europa continental. Fácil en coche.',40],
  ['estsintra','Estación de Sintra','sintra','trans',38.79983,-9.38504,'Llegada del tren desde Rossio y parada del bus 434.',5],

  ['cidadela','Cidadela de Cascais','cascais','ver',38.69365,-9.41914,'Fortaleza y paseo por el puerto deportivo.',40],
  ['rainha','Praia da Rainha','cascais','playa',38.69895,-9.41814,'Pequeña cala en pleno centro.',30],
  ['boca','Boca do Inferno','cascais','playa',38.69112,-9.43082,'Acantilados, a 20 min a pie del centro.',30],
  ['guincho','Praia do Guincho','cascais','playa',38.73316,-9.47278,'Playa salvaje con viento. Mejor en coche.',60],
  ['estcascais','Estación de Cascais','cascais','trans',38.70050,-9.41850,'Tren a Cais do Sodré.',5],

  ['portavila','Porta da Vila (Óbidos)','obidos','ver',39.35953,-9.15788,'Entrada a la villa amurallada. Probad la ginja en vaso de chocolate.',20],
  ['castobidos','Castelo de Óbidos y muralla','obidos','ver',39.36342,-9.15690,'Se puede caminar por la muralla (sin barandilla: cuidado).',75],
  ['buddha','Buddha Eden (Bacalhôa)','obidos','ver',39.27484,-9.13523,'Jardín enorme: calculad 2 h. Comprobad horario antes de ir.',120],

  ['sitio','Sítio da Nazaré (mirador)','nazare','mirador',39.60470,-9.07490,'Vistas de toda la playa. Se sube en el ascensor.',30],
  ['ascensor','Ascensor da Nazaré','nazare','trans',39.60404,-9.07395,'Funicular entre la playa y el Sítio.',10],
  ['farol','Forte de São Miguel Arcanjo (faro)','nazare','ver',39.60449,-9.08520,'Desde aquí se ven las olas gigantes (temporada oct.–mar.).',45],
  ['praianaz','Praia da Nazaré','nazare','playa',39.59718,-9.07330,'Paseo marítimo y pescado a la brasa.',45],

  ['paraguas','Umbrella Sky (calles de los paraguas)','agueda','ver',40.57233,-8.44663,'Los paraguas suelen instalarse en verano: comprobad si los hay en vuestras fechas.',45],
];
