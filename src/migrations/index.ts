import * as migration_20261019_194226_initial from './20261019_194226_initial';
import * as migration_20261021_200541_m16_practice from './20261021_200541_m16_practice';
import * as migration_20261021_202333_m17_streaks from './20261021_202333_m17_streaks';
import * as migration_20261021_204147_m18_hackathons from './20261021_204147_m18_hackathons';
import * as migration_20261108_102135_programmes from './20261108_102135_programmes';
import * as migration_20261108_121622_m21_career_call from './20261108_121622_m21_career_call';
import * as migration_20261109_134044_m31_career_requests from './20261109_134044_m31_career_requests';
import * as migration_20261109_140331_m24_signup from './20261109_140331_m24_signup';
import * as migration_20261109_141942_m24_student_id from './20261109_141942_m24_student_id';
import * as migration_20261109_143059_m32_roadmaps from './20261109_143059_m32_roadmaps';
import * as migration_20261109_144508_m32_blog from './20261109_144508_m32_blog';
import * as migration_20261109_152028_m23_programme_finder from './20261109_152028_m23_programme_finder';
import * as migration_20261109_152124_m27_unit_levels from './20261109_152124_m27_unit_levels';
import * as migration_20261109_154420_m27_career_prep from './20261109_154420_m27_career_prep';
import * as migration_20261109_161448_m28_profile from './20261109_161448_m28_profile';
import * as migration_20261109_163649_m28_id_card from './20261109_163649_m28_id_card';
import * as migration_20261109_172525_m26_instalments from './20261109_172525_m26_instalments';
import * as migration_20261109_181817_m29_lessons from './20261109_181817_m29_lessons';
import * as migration_20261109_185605_m29_lesson_progress from './20261109_185605_m29_lesson_progress';
import * as migration_20261109_192307_m30_lesson_notes from './20261109_192307_m30_lesson_notes';
import * as migration_20261109_194714_m30_lesson_doubts from './20261109_194714_m30_lesson_doubts';
import * as migration_20261110_112853_m34_opportunities from './20261110_112853_m34_opportunities';
import * as migration_20261112_024843_m35_career_evaluation from './20261112_024843_m35_career_evaluation';
import * as migration_20261112_164714_m36_intro_offer from './20261112_164714_m36_intro_offer';
import * as migration_20261113_082604_m36_course_offer_price from './20261113_082604_m36_course_offer_price';
import * as migration_20261113_092511_m36_fee_after_consultation from './20261113_092511_m36_fee_after_consultation';
import * as migration_20261115_005314_m36_seat_request from './20261115_005314_m36_seat_request';
import * as migration_20261115_155713_m37_home_programmes from './20261115_155713_m37_home_programmes';
import * as migration_20261128_171154_aptech_learning_name from './20261128_171154_aptech_learning_name';
import * as migration_20261129_182813_m42_admin_content from './20261129_182813_m42_admin_content';

export const migrations = [
  {
    up: migration_20261019_194226_initial.up,
    down: migration_20261019_194226_initial.down,
    name: '20261019_194226_initial',
  },
  {
    up: migration_20261021_200541_m16_practice.up,
    down: migration_20261021_200541_m16_practice.down,
    name: '20261021_200541_m16_practice',
  },
  {
    up: migration_20261021_202333_m17_streaks.up,
    down: migration_20261021_202333_m17_streaks.down,
    name: '20261021_202333_m17_streaks',
  },
  {
    up: migration_20261021_204147_m18_hackathons.up,
    down: migration_20261021_204147_m18_hackathons.down,
    name: '20261021_204147_m18_hackathons',
  },
  {
    up: migration_20261108_102135_programmes.up,
    down: migration_20261108_102135_programmes.down,
    name: '20261108_102135_programmes',
  },
  {
    up: migration_20261108_121622_m21_career_call.up,
    down: migration_20261108_121622_m21_career_call.down,
    name: '20261108_121622_m21_career_call',
  },
  {
    up: migration_20261109_134044_m31_career_requests.up,
    down: migration_20261109_134044_m31_career_requests.down,
    name: '20261109_134044_m31_career_requests',
  },
  {
    up: migration_20261109_140331_m24_signup.up,
    down: migration_20261109_140331_m24_signup.down,
    name: '20261109_140331_m24_signup',
  },
  {
    up: migration_20261109_141942_m24_student_id.up,
    down: migration_20261109_141942_m24_student_id.down,
    name: '20261109_141942_m24_student_id',
  },
  {
    up: migration_20261109_143059_m32_roadmaps.up,
    down: migration_20261109_143059_m32_roadmaps.down,
    name: '20261109_143059_m32_roadmaps',
  },
  {
    up: migration_20261109_144508_m32_blog.up,
    down: migration_20261109_144508_m32_blog.down,
    name: '20261109_144508_m32_blog',
  },
  {
    up: migration_20261109_152028_m23_programme_finder.up,
    down: migration_20261109_152028_m23_programme_finder.down,
    name: '20261109_152028_m23_programme_finder',
  },
  {
    up: migration_20261109_152124_m27_unit_levels.up,
    down: migration_20261109_152124_m27_unit_levels.down,
    name: '20261109_152124_m27_unit_levels',
  },
  {
    up: migration_20261109_154420_m27_career_prep.up,
    down: migration_20261109_154420_m27_career_prep.down,
    name: '20261109_154420_m27_career_prep',
  },
  {
    up: migration_20261109_161448_m28_profile.up,
    down: migration_20261109_161448_m28_profile.down,
    name: '20261109_161448_m28_profile',
  },
  {
    up: migration_20261109_163649_m28_id_card.up,
    down: migration_20261109_163649_m28_id_card.down,
    name: '20261109_163649_m28_id_card',
  },
  {
    up: migration_20261109_172525_m26_instalments.up,
    down: migration_20261109_172525_m26_instalments.down,
    name: '20261109_172525_m26_instalments',
  },
  {
    up: migration_20261109_181817_m29_lessons.up,
    down: migration_20261109_181817_m29_lessons.down,
    name: '20261109_181817_m29_lessons',
  },
  {
    up: migration_20261109_185605_m29_lesson_progress.up,
    down: migration_20261109_185605_m29_lesson_progress.down,
    name: '20261109_185605_m29_lesson_progress',
  },
  {
    up: migration_20261109_192307_m30_lesson_notes.up,
    down: migration_20261109_192307_m30_lesson_notes.down,
    name: '20261109_192307_m30_lesson_notes',
  },
  {
    up: migration_20261109_194714_m30_lesson_doubts.up,
    down: migration_20261109_194714_m30_lesson_doubts.down,
    name: '20261109_194714_m30_lesson_doubts',
  },
  {
    up: migration_20261110_112853_m34_opportunities.up,
    down: migration_20261110_112853_m34_opportunities.down,
    name: '20261110_112853_m34_opportunities',
  },
  {
    up: migration_20261112_024843_m35_career_evaluation.up,
    down: migration_20261112_024843_m35_career_evaluation.down,
    name: '20261112_024843_m35_career_evaluation',
  },
  {
    up: migration_20261112_164714_m36_intro_offer.up,
    down: migration_20261112_164714_m36_intro_offer.down,
    name: '20261112_164714_m36_intro_offer',
  },
  {
    up: migration_20261113_082604_m36_course_offer_price.up,
    down: migration_20261113_082604_m36_course_offer_price.down,
    name: '20261113_082604_m36_course_offer_price',
  },
  {
    up: migration_20261113_092511_m36_fee_after_consultation.up,
    down: migration_20261113_092511_m36_fee_after_consultation.down,
    name: '20261113_092511_m36_fee_after_consultation',
  },
  {
    up: migration_20261115_005314_m36_seat_request.up,
    down: migration_20261115_005314_m36_seat_request.down,
    name: '20261115_005314_m36_seat_request',
  },
  {
    up: migration_20261115_155713_m37_home_programmes.up,
    down: migration_20261115_155713_m37_home_programmes.down,
    name: '20261115_155713_m37_home_programmes',
  },
  {
    up: migration_20261128_171154_aptech_learning_name.up,
    down: migration_20261128_171154_aptech_learning_name.down,
    name: '20261128_171154_aptech_learning_name'
  },
  {
    up: migration_20261129_182813_m42_admin_content.up,
    down: migration_20261129_182813_m42_admin_content.down,
    name: '20261129_182813_m42_admin_content'
  },
];
