'use strict';
// Vokabellisten (Englisch <-> Deutsch), orientiert an den Themen des LehrplanPLUS Realschule Bayern.
// Aufbau: VOKABELN[schulart][klasse] = [{ id, titel, woerter: [[englisch, deutsch], ...] }]
// Mehrere erlaubte Antworten werden mit ";" getrennt.
(() => {
const V = window.VOKABELN = {};
function add(schule, klasse, id, titel, text) {
  const woerter = text.trim().split('\n').map(z => z.split(' = ').map(s => s.trim())).filter(p => p.length === 2 && p[0] && p[1]);
  ((V[schule] = V[schule] || {})[klasse] = V[schule][klasse] || []).push({ id, titel, woerter });
}
const R = (k, id, titel, t) => add('rs-by', k, id, titel, t);

/* ---------- Klasse 5 ---------- */
R(5, 'schule', 'In der Schule', `
school = Schule
classroom = Klassenzimmer
teacher = Lehrer; Lehrerin
pupil = Schüler; Schülerin
subject = Fach
lesson = Unterrichtsstunde
homework = Hausaufgabe
pencil case = Federmäppchen
ruler = Lineal
rubber = Radiergummi
bag = Tasche
desk = Schreibtisch; Pult
board = Tafel
to learn = lernen
to read = lesen
to write = schreiben
to ask = fragen
to answer = antworten
break = Pause
`);
R(5, 'familie', 'Familie und Freunde', `
family = Familie
mother = Mutter
father = Vater
brother = Bruder
sister = Schwester
grandmother = Großmutter; Oma
grandfather = Großvater; Opa
uncle = Onkel
aunt = Tante
cousin = Cousin; Cousine
parents = Eltern
friend = Freund; Freundin
baby = Baby
child = Kind
children = Kinder
twin = Zwilling
pet = Haustier
neighbour = Nachbar; Nachbarin
birthday = Geburtstag
age = Alter
`);
R(5, 'tiere', 'Tiere', `
dog = Hund
cat = Katze
horse = Pferd
rabbit = Kaninchen; Hase
mouse = Maus
bird = Vogel
fish = Fisch
cow = Kuh
pig = Schwein
sheep = Schaf
chicken = Huhn
duck = Ente
elephant = Elefant
monkey = Affe
lion = Löwe
tiger = Tiger
snake = Schlange
spider = Spinne
frog = Frosch
zoo = Zoo
`);
R(5, 'essen', 'Essen und Trinken', `
breakfast = Frühstück
lunch = Mittagessen
dinner = Abendessen
bread = Brot
butter = Butter
cheese = Käse
egg = Ei
milk = Milch
water = Wasser
apple = Apfel
banana = Banane
orange = Orange
potato = Kartoffel
tomato = Tomate
sandwich = belegtes Brot
chocolate = Schokolade
cake = Kuchen; Torte
tea = Tee
juice = Saft
hungry = hungrig
thirsty = durstig
`);

/* ---------- Klasse 6 ---------- */
R(6, 'freizeit', 'Freizeit und Hobbys', `
hobby = Hobby
free time = Freizeit
to play football = Fußball spielen
to go swimming = schwimmen gehen
to ride a bike = Fahrrad fahren
to listen to music = Musik hören
to watch TV = fernsehen
to draw = zeichnen
to sing = singen
to dance = tanzen
to cook = kochen
to collect = sammeln
to meet friends = Freunde treffen
to go shopping = einkaufen gehen
to play computer games = Computerspiele spielen
club = Verein; Klub
team = Mannschaft
match = Spiel
weekend = Wochenende
interesting = interessant
boring = langweilig
`);
R(6, 'stadt', 'Stadt und Wegbeschreibung', `
town = Stadt
village = Dorf
street = Straße
road = Straße; Weg
bridge = Brücke
church = Kirche
library = Bücherei; Bibliothek
supermarket = Supermarkt
post office = Postamt
station = Bahnhof
cinema = Kino
museum = Museum
park = Park
turn left = links abbiegen
turn right = rechts abbiegen
go straight on = geradeaus gehen
opposite = gegenüber
next to = neben
behind = hinter
in front of = vor
corner = Ecke
`);
R(6, 'wetter', 'Wetter und Jahreszeiten', `
weather = Wetter
sunny = sonnig
cloudy = bewölkt
rainy = regnerisch
windy = windig
foggy = neblig
snowy = verschneit
warm = warm
cold = kalt
hot = heiß
temperature = Temperatur
storm = Sturm
thunderstorm = Gewitter
spring = Frühling
summer = Sommer
autumn = Herbst
winter = Winter
season = Jahreszeit
umbrella = Regenschirm
rainbow = Regenbogen
`);

/* ---------- Klasse 7 ---------- */
R(7, 'kleidung', 'Kleidung und Einkaufen', `
clothes = Kleidung
jacket = Jacke
jumper = Pullover
shirt = Hemd
trousers = Hose
skirt = Rock
dress = Kleid
shoes = Schuhe
trainers = Turnschuhe
scarf = Schal
gloves = Handschuhe
to wear = tragen
to try on = anprobieren
to fit = passen
size = Größe
price = Preis
cheap = billig
expensive = teuer
sale = Schlussverkauf
customer = Kunde; Kundin
shop assistant = Verkäufer; Verkäuferin
`);
R(7, 'gefuehle', 'Gefühle und Charakter', `
happy = glücklich
sad = traurig
angry = wütend
afraid = ängstlich
nervous = nervös
excited = aufgeregt
surprised = überrascht
proud = stolz
shy = schüchtern
friendly = freundlich
kind = nett; freundlich
funny = lustig
clever = klug
lazy = faul
honest = ehrlich
brave = mutig
rude = unhöflich
polite = höflich
helpful = hilfsbereit
selfish = egoistisch
patient = geduldig
`);
R(7, 'london', 'Großbritannien und London', `
United Kingdom = Vereinigtes Königreich
England = England
Scotland = Schottland
Wales = Wales
capital = Hauptstadt
river = Fluss
tower = Turm
castle = Burg; Schloss
palace = Palast
queen = Königin
king = König
underground = U-Bahn
double-decker = Doppeldeckerbus
sight = Sehenswürdigkeit
tourist = Tourist; Touristin
history = Geschichte
tradition = Tradition
market = Markt
flag = Flagge
language = Sprache
`);

/* ---------- Klasse 8 ---------- */
R(8, 'reisen', 'Reisen und Urlaub', `
airport = Flughafen
flight = Flug
passport = Reisepass
luggage = Gepäck
ticket = Fahrkarte; Eintrittskarte; Flugticket
to book = buchen
to pack = packen
to arrive = ankommen
to depart = abfahren; abfliegen
to board = einsteigen
delay = Verspätung
customs = Zoll
harbour = Hafen
journey = Reise
trip = Ausflug
sightseeing = Besichtigungstour
to explore = erkunden
accommodation = Unterkunft
youth hostel = Jugendherberge
reservation = Reservierung
souvenir = Andenken; Souvenir
guidebook = Reiseführer
coast = Küste
to cross = überqueren
abroad = im Ausland
to rent = mieten
currency = Währung
to get lost = sich verirren
direction = Richtung
`);
R(8, 'medien', 'Medien und Internet', `
media = Medien
social network = soziales Netzwerk
to download = herunterladen
to upload = hochladen
password = Passwort
to log in = sich anmelden
screen = Bildschirm
headline = Schlagzeile
article = Artikel
newspaper = Zeitung
advertisement = Werbeanzeige; Werbung
to broadcast = senden
programme = Sendung
viewer = Zuschauer
to stream = streamen
cyberbullying = Cybermobbing
privacy = Privatsphäre
to share = teilen
to click on = anklicken
website = Webseite
search engine = Suchmaschine
reliable = zuverlässig
fake news = Falschmeldungen
to be addicted to = süchtig sein nach
online safety = Sicherheit im Internet
`);
R(8, 'umwelt', 'Umwelt und Natur', `
environment = Umwelt
pollution = Verschmutzung
climate change = Klimawandel
global warming = globale Erwärmung
to recycle = recyceln; wiederverwerten
waste = Müll; Abfall
to protect = schützen
endangered = vom Aussterben bedroht; gefährdet
species = Art
renewable energy = erneuerbare Energie
solar power = Sonnenenergie
wind farm = Windpark
to save = sparen; retten
resources = Ressourcen; Rohstoffe
fuel = Kraftstoff; Brennstoff
exhaust fumes = Abgase
flood = Überschwemmung
drought = Dürre
rainforest = Regenwald
to damage = beschädigen
harmful = schädlich
sustainable = nachhaltig
carbon dioxide = Kohlenstoffdioxid
plastic bag = Plastiktüte
to pollute = verschmutzen
`);
R(8, 'beruf', 'Berufe und Arbeitswelt', `
career = Karriere; Laufbahn
to apply for = sich bewerben um
application = Bewerbung
CV = Lebenslauf
interview = Vorstellungsgespräch
employer = Arbeitgeber
employee = Arbeitnehmer
salary = Gehalt
work experience = Betriebspraktikum; Berufserfahrung
skill = Fähigkeit
qualification = Qualifikation
to hire = einstellen
to earn = verdienen
part-time = Teilzeit
full-time = Vollzeit
colleague = Kollege; Kollegin
boss = Chef; Chefin
apprenticeship = Ausbildung
profession = Beruf
unemployed = arbeitslos
to resign = kündigen
to be in charge of = zuständig sein für
deadline = Frist; Termin
engineer = Ingenieur; Ingenieurin
electrician = Elektriker; Elektrikerin
mechanic = Mechaniker; Mechanikerin
`);
R(8, 'gesundheit', 'Gesundheit und Sport', `
health = Gesundheit
healthy = gesund
illness = Krankheit
injury = Verletzung
to injure = verletzen
to recover = sich erholen
medicine = Medikament; Medizin
pain = Schmerz
headache = Kopfschmerzen
fever = Fieber
cough = Husten
to exercise = trainieren; sich bewegen
fitness = Fitness
diet = Ernährung; Diät
balanced diet = ausgewogene Ernährung
to lose weight = abnehmen
to gain weight = zunehmen
stressed = gestresst
to relax = sich entspannen
tournament = Turnier
champion = Meister; Meisterin
coach = Trainer; Trainerin
to win = gewinnen
to lose = verlieren
to beat = schlagen
referee = Schiedsrichter
spectator = Zuschauer
`);
R(8, 'zusammen', 'Zusammenleben und Gesellschaft', `
friendship = Freundschaft
to trust = vertrauen
to argue = streiten
argument = Streit; Argument
to agree = zustimmen
to disagree = anderer Meinung sein
to apologise = sich entschuldigen
to forgive = verzeihen
jealous = eifersüchtig
lonely = einsam
to bully = mobben
respect = Respekt
to respect = respektieren
community = Gemeinschaft
neighbour = Nachbar; Nachbarin
generation = Generation
society = Gesellschaft
to belong to = gehören zu
to support = unterstützen
to cooperate = zusammenarbeiten
to solve = lösen
to get on with = sich gut verstehen mit
to fall out with = sich zerstreiten mit
to rely on = sich verlassen auf
tolerant = tolerant
equal = gleich; gleichberechtigt
rights = Rechte
to volunteer = sich freiwillig melden
`);
R(8, 'unregel', 'Unregelmäßige Verben', `
begin - began - begun = beginnen
break - broke - broken = brechen
bring - brought - brought = bringen
build - built - built = bauen
buy - bought - bought = kaufen
catch - caught - caught = fangen
choose - chose - chosen = wählen
come - came - come = kommen
do - did - done = tun; machen
draw - drew - drawn = zeichnen
drink - drank - drunk = trinken
drive - drove - driven = fahren
eat - ate - eaten = essen
fall - fell - fallen = fallen
feel - felt - felt = fühlen
find - found - found = finden
fly - flew - flown = fliegen
forget - forgot - forgotten = vergessen
get - got - got = bekommen
give - gave - given = geben
go - went - gone = gehen
grow - grew - grown = wachsen
have - had - had = haben
hear - heard - heard = hören
hide - hid - hidden = verstecken
keep - kept - kept = behalten
know - knew - known = wissen; kennen
leave - left - left = verlassen
lose - lost - lost = verlieren
meet - met - met = treffen
pay - paid - paid = bezahlen
run - ran - run = rennen
say - said - said = sagen
see - saw - seen = sehen
sell - sold - sold = verkaufen
send - sent - sent = senden; schicken
sing - sang - sung = singen
sit - sat - sat = sitzen
sleep - slept - slept = schlafen
speak - spoke - spoken = sprechen
spend - spent - spent = verbringen; ausgeben
swim - swam - swum = schwimmen
take - took - taken = nehmen
teach - taught - taught = unterrichten
tell - told - told = erzählen
think - thought - thought = denken
understand - understood - understood = verstehen
wear - wore - worn = tragen
win - won - won = gewinnen
write - wrote - written = schreiben
`);
R(8, 'verbind', 'Verbindungswörter und Redemittel', `
however = jedoch
although = obwohl
therefore = deshalb; daher
furthermore = ferner; außerdem
in addition = zusätzlich
on the one hand = einerseits
on the other hand = andererseits
in conclusion = abschließend
for example = zum Beispiel
because of = wegen
despite = trotz
while = während
as a result = als Folge
nevertheless = trotzdem; dennoch
firstly = erstens
finally = schließlich
in my opinion = meiner Meinung nach
to sum up = zusammenfassend
whereas = wohingegen
instead of = anstatt
unless = es sei denn
otherwise = sonst; andernfalls
according to = laut; gemäß
as far as I know = soweit ich weiß
I agree with = ich stimme zu mit
`);

/* ---------- Klasse 9 ---------- */
R(9, 'politik', 'Politik und Gesellschaft', `
government = Regierung
election = Wahl
to vote = wählen; abstimmen
parliament = Parlament
law = Gesetz
citizen = Bürger; Bürgerin
democracy = Demokratie
freedom = Freiheit
human rights = Menschenrechte
poverty = Armut
wealth = Reichtum
unemployment = Arbeitslosigkeit
immigrant = Einwanderer; Einwanderin
refugee = Flüchtling
to discriminate = diskriminieren
crime = Verbrechen
to protest = protestieren
demonstration = Demonstration
tax = Steuer
to elect = wählen
`);
R(9, 'zukunft', 'Zukunft und Technik', `
technology = Technologie; Technik
invention = Erfindung
to invent = erfinden
robot = Roboter
artificial intelligence = künstliche Intelligenz
device = Gerät
battery = Akku; Batterie
to develop = entwickeln
development = Entwicklung
progress = Fortschritt
advantage = Vorteil
disadvantage = Nachteil
to predict = vorhersagen
in the future = in der Zukunft
space = Weltraum
spaceship = Raumschiff
research = Forschung
scientist = Wissenschaftler; Wissenschaftlerin
to replace = ersetzen
dangerous = gefährlich
`);
R(9, 'kultur', 'Kultur und Literatur', `
novel = Roman
author = Autor; Autorin
poem = Gedicht
plot = Handlung
character = Figur; Charakter
setting = Schauplatz
main character = Hauptfigur
chapter = Kapitel
to describe = beschreiben
to compare = vergleichen
theme = Thema
message = Botschaft
audience = Publikum
performance = Aufführung
stage = Bühne
director = Regisseur; Regisseurin
exhibition = Ausstellung
painting = Gemälde
century = Jahrhundert
heritage = Erbe
`);

/* ---------- Klasse 10 ---------- */
R(10, 'arbeit', 'Bewerbung und Arbeitswelt', `
cover letter = Anschreiben
reference = Referenz; Zeugnis
job advertisement = Stellenanzeige
requirements = Anforderungen
to be responsible for = verantwortlich sein für
team player = Teamplayer
flexible = flexibel
reliable = zuverlässig
motivated = motiviert
strengths = Stärken
weaknesses = Schwächen
to improve = verbessern
career opportunities = Aufstiegsmöglichkeiten
working hours = Arbeitszeiten
contract = Vertrag
to negotiate = verhandeln
promotion = Beförderung
to succeed = Erfolg haben
challenge = Herausforderung
self-employed = selbstständig
`);
R(10, 'global', 'Globalisierung und Wirtschaft', `
globalisation = Globalisierung
economy = Wirtschaft
trade = Handel
export = Ausfuhr; Export
import = Einfuhr; Import
company = Firma; Unternehmen
multinational = multinationaler Konzern
developing country = Entwicklungsland
industrialised country = Industrieland
to produce = herstellen
production = Produktion
consumer = Verbraucher; Verbraucherin
supply = Angebot
demand = Nachfrage
fair trade = fairer Handel
to outsource = auslagern
competition = Konkurrenz; Wettbewerb
profit = Gewinn
to depend on = abhängen von
cheap labour = billige Arbeitskräfte
`);
})();
