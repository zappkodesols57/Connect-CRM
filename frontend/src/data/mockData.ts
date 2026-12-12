import { Client, Employee, AdHocTask, ChatMessage, SocialMediaTracker, ShootSchedule } from '../types';

export const INITIAL_EMPLOYEES: Employee[] = [
  { id: 1634, user_id: "922614612", first_name: "Shreya", last_name: "Thakur", email_id: "shreya.thakur@zappcode.in", team_group: "Social Media Team", mobile_number: "922614612", designation: "Digital Marketing Manager", avatar_color: "bg-indigo-600", is_manager: true, can_assign_tasks: true },
  { id: 1600, user_id: "9834998359", first_name: "Gaurav", last_name: "Bhingare", email_id: "gaurav.bhingare@zappcode.in", team_group: "Social Media Team", mobile_number: "9834998359", designation: "Jr. Video Editor", avatar_color: "bg-purple-600", is_manager: false, can_assign_tasks: false },
  { id: 1597, user_id: "7447682328", first_name: "Achal", last_name: "Ragit", email_id: "aachal.ragit@zappcode.in", team_group: "Social Media Team", mobile_number: "7447682328", designation: "Graphic Designer", avatar_color: "bg-pink-600", is_manager: false, can_assign_tasks: false },
  { id: 1617, user_id: "9322621335", first_name: "Rohan", last_name: "Katre", email_id: "rohankatre90@gmail.com", team_group: "Social Media Team", mobile_number: "9322621335", designation: "Graphic Designer", avatar_color: "bg-blue-600", is_manager: false, can_assign_tasks: false },
  { id: 1598, user_id: "7517061696", first_name: "Prachi", last_name: "Pantawane", email_id: "prachi.pantawane@zappcode.in", team_group: "Social Media Team", mobile_number: "7517061696", designation: "Digital Marketing Executive", avatar_color: "bg-teal-600", is_manager: false, can_assign_tasks: false },
  { id: 1594, user_id: "8668988901", first_name: "Achal", last_name: "Wankhede", email_id: "achal.wankhede@zappcode.in", team_group: "Social Media Team", mobile_number: "8668988901", designation: "SEO Exceutive", avatar_color: "bg-amber-600", is_manager: false, can_assign_tasks: false },
  { id: 1629, user_id: "8805841001", first_name: "Diksha", last_name: "Bisen", email_id: "bisendiksha97@gmail.com", team_group: "Social Media Team", mobile_number: "8805841001", designation: "Intern Digital Marketing", avatar_color: "bg-emerald-600", is_manager: false, can_assign_tasks: false },
  { id: 1623, user_id: "9325053129", first_name: "Prerna", last_name: "Yewle", email_id: "prernayewle091@gmail.com", team_group: "Social Media Team", mobile_number: "9325053129", designation: "Intern eCommerce Management", avatar_color: "bg-cyan-600", is_manager: false, can_assign_tasks: false },
];

export const INITIAL_CHAT_MESSAGES: ChatMessage[] = [];

export const INITIAL_SOCIAL_TRACKERS: SocialMediaTracker[] = [];

export const INITIAL_SHOOT_SCHEDULES: ShootSchedule[] = [];

export const INITIAL_ADHOC_TASKS: AdHocTask[] = [];

export const INITIAL_CLIENTS: Client[] = [];
