// Карта мира: все локации и сцены игры. Используют игра и пульт ведущей.
import { hotelLocation, hotelScenes } from './scenes/hotel.js';
import { streetLocation, streetScenes } from './scenes/street.js';
import { roofsLocation, roofsScenes } from './scenes/roofs.js';
import { cellarScenes } from './scenes/cellar.js';
import { depotLocation, depotScenes } from './scenes/depot.js';
import { questScenes, applyQuestUses, QUEST_SCENE_NAMES } from './quests.js';

// «Короткая ночь» (21.12): подвал ломбарда убран из карты, его сцены остались в коде, но туда не попасть
export const LOCATIONS = { ...hotelLocation, ...streetLocation, ...roofsLocation, ...depotLocation };
export const SCENES = { ...hotelScenes, ...streetScenes, ...roofsScenes, ...cellarScenes, ...depotScenes, ...questScenes };
// предметы личных дел, которые принимают портье, Ёлка, крыса и голубь
applyQuestUses(LOCATIONS);

// названия сцен для хроники ведущей
export const SCENE_NAMES = {
  intro: 'вступление', hotel_enter: 'вошёл в лобби', porter: 'допрос портье', keys: 'ключница', tree: 'ёлка без Звезды', tree_glitter: 'блёстки у ёлки',
  tree_yo: 'вернул Ёлке букву «Ё»', elevator: 'лифт на крышу', afer_hub: 'разговор с Афер',
  street_enter: 'вышел на Улицу Вывесок', candy: 'кондитерская', sign: 'чинит вывеску', sign_done: 'вывеска «ГУЛЯЮ»', cart: 'тележка с морковкой',
  pawn: 'торгуется в ломбарде', pawn_badge: 'пугает крысу значком', pawn_yo: 'показал крысе букву «Ё»', hatch: 'люк в подвал', hatch_open: 'открыл люк золотым ключом',
  pigeon: 'голубь-информатор', pigeon_pay: 'платит голубю', pigeon_glitter: 'дразнит голубя блёстками', organ: 'шарманщик', cat: 'чёрный кот',
  roofs_enter: 'поднялся на крыши', snowman: 'снеговик-часовой', snowman_carrot: 'отдал снеговику морковку', snowman_badge: 'показал снеговику значок',
  vane: 'флюгер', clock: 'башенные часы', sweep: 'трубочист', crow: 'ворона', cat_stash: 'кошачий тайник',
  cellar_enter: 'спустился в подвал ломбарда', ledger: 'читает гроссбух крысы', bell_jar: 'стеклянный колпак', jar_shard: 'банка с осколком', safe: 'сейф', shelves: 'полки с заложенным',
  ...QUEST_SCENE_NAMES,
  train_arrival: 'встречает поезд', santa_talk: 'говорит с Дедом Морозом', wall: 'стена улик', loco: 'паровоз', verdict: 'получает печать', ending: 'концовка',
};

// секреты мира (id документа в claims → как называть)
export const SECRETS = { carrot: 'Морковка' };

export const TRIAL_NAMES = { sign: 'вывеска', scale: 'весы ломбарда', jumps: 'прыжки по крышам', clock: 'башенные часы', lockbox: 'шкатулка крысы' };

export const INBOX_NAMES = {
  whisper: 'шёпот Афер', gift: 'подарок', take: 'пропажу', curse: 'гирлянду на шею', move: 'перенос', play: 'сцену',
  letter: 'письмо', ride: 'такси', steal: 'ловкость рук', loot: 'добычу', loot_fail: 'пустую добычу', parcel: 'тикающую посылку',
  expose: 'статью в «Вестнике»', scoop: 'сенсацию', warrant: 'ордер', box: 'коробку на распаковку',
};
