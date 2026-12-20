// Карта мира: все локации и сцены игры. Используют игра и пульт ведущей.
import { hotelLocation, hotelScenes } from './scenes/hotel.js';

export const LOCATIONS = { ...hotelLocation };
export const SCENES = { ...hotelScenes };

// названия сцен для хроники ведущей
export const SCENE_NAMES = {
  intro: 'вступление', hotel_enter: 'вошёл в лобби', porter: 'допрос портье', keys: 'ключница', tree: 'ёлка без Звезды',
  elevator: 'лифт на крышу', door: 'выход на улицу', afer_hub: 'разговор с Афер',
};

// секреты мира (id документа в claims → как называть)
export const SECRETS = { goldkey: 'Золотой ключ', yo: 'Буква «Ё»', carrot: 'Морковка' };

export const INBOX_NAMES = {
  whisper: 'шёпот Афер', gift: 'подарок', take: 'пропажу', curse: 'гирлянду на шею', move: 'перенос', play: 'сцену',
  letter: 'письмо', ride: 'такси', steal: 'ловкость рук', loot: 'добычу', loot_fail: 'пустую добычу', parcel: 'тикающую посылку',
  expose: 'статью в «Вестнике»', scoop: 'сенсацию', warrant: 'ордер',
};
