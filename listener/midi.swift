// LAMP's MIDI ears (macOS 11 or later): writes what pedals, pads and keyboards send, one line of JSON each. midi.js starts it; it ends when its input closes.
// It also appears to other programs as a MIDI output called LAMP, so Ableton Live and others can send cues straight to it.
import CoreMIDI
import Foundation

setvbuf(stdout, nil, _IOLBF, 0)
let out = DispatchQueue(label: "out")
func say(_ s: String) { out.async { print(s) } }
var client = MIDIClientRef(), port = MIDIPortRef(), door = MIDIEndpointRef(), joined = Set<MIDIEndpointRef>()

func name(_ e: MIDIEndpointRef) -> String {
    var s: Unmanaged<CFString>?; MIDIObjectGetStringProperty(e, kMIDIPropertyDisplayName, &s)
    return (s?.takeRetainedValue() as String?) ?? "MIDI"
}
let heard: MIDIReceiveBlock = { list, _ in
    for p in list.unsafeSequence() { for w in p.sequence() where w >> 28 == 2 {
        let kind = (w >> 20) & 15, ch = ((w >> 16) & 15) + 1, a = (w >> 8) & 127, b = w & 127
        switch kind {
        case 9 where b > 0: say("{\"k\":\"n\",\"ch\":\(ch),\"n\":\(a),\"v\":\(b)}")
        case 8, 9: say("{\"k\":\"n\",\"ch\":\(ch),\"n\":\(a),\"v\":0}")
        case 11: say("{\"k\":\"c\",\"ch\":\(ch),\"n\":\(a),\"v\":\(b)}")
        case 12: say("{\"k\":\"p\",\"ch\":\(ch),\"n\":\(a),\"v\":127}")
        default: break
        }
    } }
}
func look() {   // everything plugged in now; called again when something is plugged in or taken out
    let all = (0..<MIDIGetNumberOfSources()).map { MIDIGetSource($0) }.filter { e in
        var off: Int32 = 0; MIDIObjectGetIntegerProperty(e, kMIDIPropertyOffline, &off); return e != 0 && off == 0 }
    for e in all where !joined.contains(e) { MIDIPortConnectSource(port, e, nil) }
    joined = Set(all)
    if let d = try? JSONSerialization.data(withJSONObject: ["devices": all.map(name)]), let s = String(data: d, encoding: .utf8) { say(s) }
}
let made = MIDIClientCreateWithBlock("LAMP" as CFString, &client) { m in if m.pointee.messageID == .msgSetupChanged { DispatchQueue.main.async { look() } } }
guard made == noErr, MIDIInputPortCreateWithProtocol(client, "In" as CFString, ._1_0, &port, heard) == noErr else { print("{\"error\":\"midi\"}"); exit(1) }
MIDIDestinationCreateWithProtocol(client, "LAMP" as CFString, ._1_0, &door, heard)
DispatchQueue.global().async { while readLine() != nil {}; exit(0) }
look()
RunLoop.main.run()
