// Customer support for dental practices (guide video). Sandbox only, fictional data only. Re-run before each take.
use App\Models\{Organization, User, Contact, Conversation, AgentRequest, RequestType, AiKnowledgeItem, OrganizationSetting};
use Illuminate\Support\Facades\{Auth, DB, Http};
$org = Organization::where('slug', 'z360-guides')->firstOrFail(); $org->switchTo(); Auth::login(User::find(6));
$DENTIST = "I'm sorry you're in pain. Dr. Nair's team will call you back as soon as they can. If you can't wait, call our on-call line at (415) 555-0199. If you have trouble breathing or swallowing, call 911 now.";
$ago = fn ($m) => now()->subSeconds((int) ($m * 60));
$say = function ($conv, $dir, $text, $sender, $min) use ($org, $ago) { DB::table('messages')->insert(['organization_id' => $org->id, 'conversation_id' => $conv, 'sender_id' => $sender, 'direction' => $dir, 'content' => $text,
    'status' => 'delivered', 'type' => 'text', 'metadata' => json_encode([]), 'created_at' => $ago($min), 'updated_at' => $ago($min)]); };
$seal = function ($id, $min, $userMin) use ($ago) { DB::table('conversations')->where('id', $id)->update(['last_message_at' => $ago($min), 'last_user_message_at' => $ago($userMin), 'updated_at' => $ago($min)]); };
$wipe = function ($conv) { foreach (AgentRequest::where('thread_id', Conversation::find($conv)->deep_agent_thread_id ?: 'none')->get() as $r) { $r->message?->delete(); $r->delete(); } DB::table('messages')->where('conversation_id', $conv)->delete(); };
$types = RequestType::pluck('id', 'title');
$req = function ($conv, $type, $prio, $title, $desc, $opts, $min, $to) use ($types, $ago) {
    $r = new AgentRequest(['title' => $title, 'description' => $desc, 'priority' => $prio, 'type_id' => $types[$type]]);
    $r->thread_id = Conversation::find($conv)->deep_agent_thread_id; $r->surface = 'inbox'; $r->status = 'open'; $r->owner_user_id = null; $r->options = $opts; $r->_assigned_user_ids = []; $r->save();
    DB::table('agent_requests')->where('id', $r->id)->update(['created_at' => $ago($min), 'updated_at' => $ago($min)]);
    DB::table('messages')->where('composition_type', AgentRequest::class)->where('composition_id', $r->id)->update(['created_at' => $ago($min), 'updated_at' => $ago($min)]);
    $r->refresh(); $r->assignUsers([$to]); return $r; };
$convFor = function ($identifier, $thread) use ($org, $ago) { $c = Conversation::where('identifier_id', $identifier)->where('type', 'phone')->first();
    if (! $c) { $id = DB::table('conversations')->insertGetId(['organization_id' => $org->id, 'identifier_id' => $identifier, 'type' => 'phone', 'channel_type' => App\Models\AuthenticatedPhoneNumber::class, 'channel_id' => 63, 'is_favorite' => false, 'is_archived' => false,
        'metadata' => json_encode(['followup_attempts' => 0]), 'created_at' => $ago(30), 'updated_at' => $ago(30), 'last_message_at' => $ago(30)]); $c = Conversation::find($id); }
    $c->forceFill(['deep_agent_thread_id' => $thread])->saveQuietly(); return $c; };

// Older conversations: move each so its last message is recent (text unchanged).
foreach ([173 => 48, 172 => 75, 181 => 95, 178 => 130, 171 => 190, 182 => 1300, 174 => 1500, 175 => 1600, 179 => 1650, 176 => 1800, 180 => 2900, 177 => 3000] as $id => $min) {
    $last = DB::table('messages')->where('conversation_id', $id)->max('created_at'); if (! $last) { continue; }
    $d = (int) Illuminate\Support\Carbon::parse($last)->diffInSeconds($ago($min), false);
    DB::statement("update messages set created_at = created_at + interval '$d seconds', updated_at = updated_at + interval '$d seconds' where conversation_id = ?", [$id]);
    DB::table('conversations')->where('id', $id)->update(['last_message_at' => $ago($min), 'updated_at' => $ago($min)]);
}
// Jordan Avery
$wipe(170); $j = Conversation::find(170);
$say(170, 'inbound', "Hi, this is Jordan. I'm new to the area and need a cleaning and exam. Do you have anything next week?", null, 11);
$say(170, 'outbound', 'Hi Jordan, welcome! We have Tuesday at 10:00 AM or Thursday at 2:30 PM. Which works better?', 0, 10);
$say(170, 'inbound', 'Tuesday at 10 please.', null, 7);
$say(170, 'outbound', "Great choice. I've asked the front desk to confirm Tuesday at 10:00 AM. You'll get a text as soon as it's booked.", 0, 6);
$req(170, 'Booking approval', 'high', "Approve Tuesday 10:00 AM for Jordan Avery's first visit?", 'Jordan Avery is a new patient asking for a cleaning and exam. Jordan picked Tuesday at 10:00 AM. Please approve the booking or pick another time.',
    [['id' => 'approve', 'label' => 'Approve Tuesday 10:00 AM'], ['id' => 'thursday', 'label' => 'Offer Thursday 2:30 PM']], 6, 4);
$j->forceFill(['agent_status' => null, 'agent_summary' => "Jordan is new to the area and wants a cleaning and exam. Zeke offered Tuesday 10:00 AM or Thursday 2:30 PM, and Jordan picked Tuesday 10:00 AM.\nNext: Approve the Tuesday 10:00 AM booking and send Jordan a confirmation text.\nWaiting On: Jamie Rivera to approve the booking", 'agent_summary_last_updated' => $ago(6)])->saveQuietly();
$j->setAssignedUserIds([0, 6]); $seal(170, 6, 7);
// Mia Castillo: urgent
$m = $convFor(447, '6f1c2a10-0000-4000-8000-000000000021'); $wipe($m->id); AgentRequest::where('title', 'Swelling after extraction: call the patient back?')->get()->each(function ($r) { $r->message?->delete(); $r->delete(); });
$say($m->id, 'inbound', 'My jaw is swollen and it hurts.', null, 22); $say($m->id, 'outbound', $DENTIST, 0, 21.4);
$req($m->id, 'Clinical question', 'urgent', 'Swollen jaw and pain: call Mia Castillo back', 'Mia Castillo texted: "My jaw is swollen and it hurts." I sent your message with the on-call number and gave no advice. Please call Mia at (415) 555-0128.', [], 21.3, 5);
$m->forceFill(['agent_status' => null, 'agent_summary' => "Mia texted that her jaw is swollen and it hurts. Zeke sent the dentist's message.\nNext: Call Mia back.\nWaiting On: Dr. Priya Nair", 'agent_summary_last_updated' => $ago(21)])->saveQuietly(); $m->setAssignedUserIds([0, 5]); $seal($m->id, 21.3, 22);
// Lucas Romero: cancel, Zeke waits for an approval
$l = $convFor(445, '6f1c2a10-0000-4000-8000-000000000022'); $wipe($l->id); $say($l->id, 'inbound', "Hi, it's Lucas. I need to cancel my cleaning on Friday. Something came up at work.", null, 34);
$l->forceFill(['agent_status' => 'interrupted', 'agent_summary' => "Lucas wants to cancel his Friday cleaning because of work.\nNext: Approve the cancellation.\nWaiting On: Your team", 'agent_summary_last_updated' => $ago(33)])->saveQuietly(); $l->setAssignedUserIds([0, 4]); $seal($l->id, 34, 34);
foreach ([7 => 85, 102 => 60, 101 => 70, 10 => 150, 103 => 125, 8 => 240, 9 => 1400, 11 => 1500, 4 => 1600] as $id => $min) { DB::table('agent_requests')->where('id', $id)->update(['created_at' => $ago($min), 'updated_at' => $ago($min)]); }
// Knowledge Base: one short document for each topic
AiKnowledgeItem::query()->get()->each->delete();
$kb = ['Cancellation policy' => "Please tell us at least one full working day before your visit if you need to move or cancel it.\n\nText or call the front desk, and we'll find you another time.",
 'Hours' => "We're open Monday to Friday, 8:00 AM to 5:00 PM.\n\nWe're closed on Saturday and Sunday, and on public holidays.",
 'Insurance plans' => "We take Brightway Dental PPO and Brightway Dental Basic.\n\nIf a patient has another plan, take the plan name and member ID. Dana checks it and replies.",
 'New patients' => "We're taking new patients.\n\nPlease bring a photo ID, your insurance card if you have one, and a list of any medicines you take.",
 'Parking' => "Free parking is behind the building. The entrance is on the side street.\n\nThere is step-free access from the car park.",
 'Services' => "Cleanings and exams\nFillings and crowns\nWhitening\nBraces and clear aligners\nChildren's dentistry"];
foreach ($kb as $t => $c) { AiKnowledgeItem::create(['title' => $t, 'parent_id' => 0, 'content' => $c, 'type' => 'document']); }
DB::table('ai_knowledge_items')->where('organization_id', $org->id)->update(['is_synced' => false, 'last_synced_at' => null]);
// Settings: each scene turns these on by hand
$day = [['start_time' => '08:00', 'end_time' => '17:00']];
OrganizationSetting::set(['cpaas_schedule' => ['timezone' => 'America/Chicago', 'days' => ['monday' => $day, 'tuesday' => $day, 'wednesday' => $day, 'thursday' => $day, 'friday' => $day, 'saturday' => null, 'sunday' => null]],
 'agent_timezone' => 'America/Chicago', 'unavailability_option' => 'voicemail', 'receiving_user_unavailability_option' => 'voicemail', 'receiving_user_ring_timeout_secs' => 25, 'livechat_default_assignees' => [6], 'aiStudioKnowledgebaseSyncStatus' => false, 'aiStudioKnowledgebaseSyncText' => '']);
DB::table('authenticated_phone_numbers')->where('id', 63)->update(['default_assignees' => json_encode([6])]);
Http::post('http://mock-aegra:8000/reset-demo');
echo "SEED_OK mia {$m->id} lucas {$l->id}\n";
