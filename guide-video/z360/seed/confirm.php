// After the booking is approved on camera: Zeke's confirmation text (scripted; there is no live agent in the sandbox).
use App\Models\{Organization, Conversation}; use Illuminate\Support\Facades\DB;
$org = Organization::where('slug', 'z360-guides')->first(); $org->switchTo();
DB::table('messages')->where('conversation_id', 170)->where('content', 'like', "You're booked%")->delete();
$t = now()->subSeconds(5);
DB::table('messages')->insert(['organization_id' => $org->id, 'conversation_id' => 170, 'sender_id' => 0, 'direction' => 'outbound', 'content' => "You're booked, Jordan! Tuesday at 10:00 AM for a cleaning and exam. See you then.", 'status' => 'delivered', 'type' => 'text', 'metadata' => '[]', 'created_at' => $t, 'updated_at' => $t]);
DB::table('conversations')->where('id', 170)->update(['last_message_at' => $t, 'updated_at' => $t]);
Conversation::find(170)->forceFill(['agent_summary' => "Jordan is new to the area and wants a cleaning and exam. Jamie Rivera approved Tuesday 10:00 AM, and Zeke sent Jordan a confirmation text.", 'agent_summary_last_updated' => $t])->saveQuietly();
echo "CONFIRM_OK\n";
