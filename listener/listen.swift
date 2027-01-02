// LAMP's ears on a Mac: turns what the microphone hears into words, on this computer only (Apple's SpeechAnalyzer, macOS 26 and later).
// Started and stopped by listen.js. Writes one JSON object a line:
//   {"ready":"en_GB"}   {"t":"words so far"} (may still change)   {"t":"words","f":true} (settled)   {"level":0.2} (loudness)   {"error":"mic|language|old|device", "say":"..."}
// Reads one a line: {"words":["names and lines to expect"]}. When LAMP goes, its input closes and this program ends.
// listen read <picture> ...: writes the words in each picture, {"read":"file","text":"..."} (Apple's Vision, also on this computer only)
// listen <language> [langs] [get] [hold] [far] [file <sound file>]: langs = only says which languages this Mac can recognise; hold = for the music director's button (server/voice.js): the microphone is open, but its sound is thrown away except between {"open":true} and {"open":false}; {"done":true} follows once those words are settled (with the "n" that came with open:false); words from before the button went down are left out; {"d":["other ways","to hear it"]} is a second opinion, with "e" when that part is settled. far = the sound comes from the MD's own phone or tablet, so this computer's microphone stays closed: {"open":true,"far":true}, then {"pcm":"base64"} (16 kHz, 16 bits, one channel). get = may fetch Apple's speech file for that language; file = for tests, in place of the microphone
import Speech
import AVFoundation
import Vision

let lock = NSLock()
func put(_ o: [String: Any]) {
  guard let d = try? JSONSerialization.data(withJSONObject: o) else { return }
  lock.lock(); FileHandle.standardOutput.write(d + Data([10])); lock.unlock()
}
func stop(_ error: String, _ say: String = "") -> Never { put(["error": error, "say": say]); exit(1) }

final class Feed {   // sound in any format -> the format the recogniser wants
  let to: AVAudioFormat, out: AsyncStream<AnalyzerInput>.Continuation
  var conv: AVAudioConverter?, said = Date.distantPast
  var sent = 0.0, mark = 0.0   // seconds of sound handed over so far, and where the present press begins
  func old(_ end: CMTime) -> Bool { gate.lock(); defer { gate.unlock() }; return hold && end.seconds <= mark + 0.3 }   // settled words of the press before come up to 0.15 s late: pressed again at once, "chorus" was heard twice
  func hand(_ b: AVAudioPCMBuffer) { sent += Double(b.frameLength) / to.sampleRate; out.yield(AnalyzerInput(buffer: b)) }
  let gate = NSLock(); var hold = false, open = false, far = false, before: [AVAudioPCMBuffer] = []   // hold: only the last moment is kept, so that a word begun as the button goes down is whole
  func pass(_ on: Bool, _ away: Bool = false) { gate.lock(); if on { far = away; if away { before = [] } }; if on && !open { mark = sent; quiet(0.3); for b in before { hand(b) }; before = [] }; open = on; gate.unlock() }
  // a little silence first: without it, a single short word ("verse", "bridge") often comes back as nothing at all. It is handed over at once, so nobody waits for it. None after: finalize() then sometimes never returns
  func quiet(_ secs: Double) {
    let n = AVAudioFrameCount(to.sampleRate * secs); guard let b = AVAudioPCMBuffer(pcmFormat: to, frameCapacity: n) else { return }; b.frameLength = n
    for x in UnsafeMutableAudioBufferListPointer(b.mutableAudioBufferList) { if let d = x.mData { memset(d, 0, Int(x.mDataByteSize)) } }; hand(b)
  }
  func give(_ b: AVAudioPCMBuffer) {
    gate.lock(); defer { gate.unlock() }; if !hold || open { hand(b); return }
    before.append(b); var n = before.reduce(0) { $0 + Double($1.frameLength) }; while n > to.sampleRate * 0.4, let f = before.first { n -= Double(f.frameLength); before.removeFirst() }
  }
  func mic(_ b: AVAudioPCMBuffer) { gate.lock(); let skip = open && far; gate.unlock(); if !skip { add(b) } }   // this computer's own microphone: not while the MD's is used
  static let sent = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: 16000, channels: 1, interleaved: true)!
  func pcm(_ d: Data) {
    let n = d.count / 2; guard far, n > 0, let b = AVAudioPCMBuffer(pcmFormat: Feed.sent, frameCapacity: AVAudioFrameCount(n)) else { return }
    b.frameLength = AVAudioFrameCount(n); d.copyBytes(to: UnsafeMutableRawBufferPointer(start: b.int16ChannelData![0], count: n * 2), count: n * 2); add(b)
  }
  init(_ to: AVAudioFormat, _ out: AsyncStream<AnalyzerInput>.Continuation) { self.to = to; self.out = out }
  func add(_ b: AVAudioPCMBuffer) {
    if let x = b.floatChannelData, Date().timeIntervalSince(said) > 0.25 {
      said = Date(); var s: Float = 0; for i in 0..<Int(b.frameLength) { s += x[0][i * b.stride] * x[0][i * b.stride] }
      put(["level": Double((s / Float(max(1, b.frameLength))).squareRoot())])
    }
    if conv == nil || conv!.inputFormat != b.format { conv = AVAudioConverter(from: b.format, to: to); conv?.primeMethod = .none }
    guard let c = conv, let r = AVAudioPCMBuffer(pcmFormat: to, frameCapacity: AVAudioFrameCount(Double(b.frameLength) * to.sampleRate / b.format.sampleRate) + 64) else { return }
    var given = false, e: NSError?
    c.convert(to: r, error: &e) { _, s in if given { s.pointee = .noDataNow; return nil }; given = true; s.pointee = .haveData; return b }
    if e == nil && r.frameLength > 0 { give(r) }
  }
}

@main struct Listen {
  static func main() async {
    let a = Array(CommandLine.arguments.dropFirst()), want = a.first ?? "en", file = a.firstIndex(of: "file").map { a[$0 + 1] }
    if want == "read" {   // the words in pictures (PDF pages and slides that are pictures): one line for each file
      for f in a.dropFirst() {
        func seen(_ langs: [String]) -> String {
          let r = VNRecognizeTextRequest(); r.recognitionLevel = .accurate; r.recognitionLanguages = langs
          try? VNImageRequestHandler(url: URL(fileURLWithPath: f)).perform([r]); return (r.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator: "\n")
        }
        let han = seen(["zh-Hans", "zh-Hant", "en-US"]), n = han.unicodeScalars.filter { (0x4E00...0x9FFF).contains($0.value) }.count   // the Chinese reader sees Chinese or nothing; the other one is better at our own letters
        put(["read": f, "text": n > 3 ? han : seen(["en-US"])])
      }
      exit(0)
    }
    guard SpeechTranscriber.isAvailable else { stop("old") }
    if a.contains("langs") { put(["langs": await SpeechTranscriber.supportedLocales.map { $0.identifier(.bcp47) }]); exit(0) }
    // the language as this Mac speaks it (English of Britain, say), if the recogniser knows it
    let all = await SpeechTranscriber.supportedLocales, have = await SpeechTranscriber.installedLocales
    let fits: (Locale) -> Bool = { $0.identifier(.bcp47) == want || $0.language.languageCode?.identifier == Locale(identifier: want).language.languageCode?.identifier }
    let mine = await SpeechTranscriber.supportedLocale(equivalentTo: want.contains("-") ? Locale(identifier: want) : Locale.current)
    guard let locale = mine.flatMap({ m in fits(m) && have.contains(m) ? m : nil }) ?? have.first(where: fits) ?? mine.flatMap({ fits($0) ? $0 : nil }) ?? all.first(where: fits) else { stop("language", "unknown") }
    let hold = a.contains("hold"), t = SpeechTranscriber(locale: locale, transcriptionOptions: [], reportingOptions: hold ? [.volatileResults, .fastResults, .alternativeTranscriptions] : [.volatileResults, .fastResults], attributeOptions: [])
    // for the MD's short phrases a second recogniser listens too: the one behind this Mac's Dictation, told to expect a few words. Only if its English is already on this Mac
    let kept = hold ? await DictationTranscriber.installedLocales : [], near = kept.first(where: { $0.identifier(.bcp47) == locale.identifier(.bcp47) }) ?? kept.first(where: fits)
    let d = near.map { DictationTranscriber(locale: $0, contentHints: [.shortForm], transcriptionOptions: [], reportingOptions: [.volatileResults, .alternativeTranscriptions, .frequentFinalization], attributeOptions: []) }, ears: [any SpeechModule] = d.map { [t, $0] } ?? [t]
    do {
      if let ask = try await AssetInventory.assetInstallationRequest(supporting: [t]) {
        if !a.contains("get") { stop("language", "get") }
        put(["getting": true]); try await ask.downloadAndInstall()
      }
    } catch { stop("language", error.localizedDescription) }
    let away = a.contains("far")
    if file == nil && !away {
      if AVCaptureDevice.default(for: .audio) == nil { stop("device") }
      if !(await AVCaptureDevice.requestAccess(for: .audio)) { stop("mic") }
    }
    guard let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: ears) else { stop("old") }
    let an = SpeechAnalyzer(modules: ears), (sound, out) = AsyncStream.makeStream(of: AnalyzerInput.self), feed = Feed(format, out)
    feed.hold = hold
    func play(_ file: String) async throws {   // a sound file in place of the microphone, at the speed it is spoken
      let f = try AVAudioFile(forReading: URL(fileURLWithPath: file))
      while f.framePosition < f.length, let b = AVAudioPCMBuffer(pcmFormat: f.processingFormat, frameCapacity: 2048) { try f.read(into: b); if b.frameLength == 0 { break }; feed.add(b); try await Task.sleep(for: .seconds(Double(b.frameLength) / f.processingFormat.sampleRate)) }
    }
    Thread.detachNewThread {
      while let l = readLine() {
        guard let o = try? JSONSerialization.jsonObject(with: Data(l.utf8)) as? [String: Any] else { continue }
        if let on = o["open"] as? Bool, feed.hold {
          if on { feed.pass(true, o["far"] as? Bool ?? false); if let file { Task { try? await play(file) } } }
          else { let n = o["n"] as? Int ?? 0; Task { if !feed.far { try? await Task.sleep(for: .seconds(0.15)) }; feed.pass(false); try? await an.finalize(through: nil); put(["done": true, "n": n]) } }   // the end of the last word still counts (the MD's own device waits for it by itself)
          continue
        }
        if let p = o["pcm"] as? String { if let d = Data(base64Encoded: p) { feed.pcm(d) }; continue }
        guard let w = o["words"] as? [String] else { continue }
        Task { let c = AnalysisContext(); c.contextualStrings[.general] = w; try? await an.setContext(c) }
      }
      if file == nil || feed.hold { exit(0) }
    }
    let second = Task { if let d { do { for try await r in d.results where !feed.old(r.range.end) { put(["d": r.alternatives.map { String($0.characters) }, "e": r.isFinal]) } } catch {} } }
    let read = Task { do { for try await r in t.results where !feed.old(r.range.end) { var o: [String: Any] = ["t": String(r.text.characters)]; if r.isFinal { o["f"] = true }; if hold && r.alternatives.count > 1 { o["d"] = r.alternatives.map { String($0.characters) } }; put(o) } } catch { stop("device", error.localizedDescription) } }
    let engine = AVAudioEngine()
    func open() throws {   // the microphone chosen in System Settings; opened again when another one is plugged in
      let i = engine.inputNode; i.removeTap(onBus: 0); let f = i.outputFormat(forBus: 0)
      if f.sampleRate == 0 || f.channelCount == 0 { stop("device") }
      i.installTap(onBus: 0, bufferSize: 2048, format: f) { b, _ in feed.mic(b) }
      engine.prepare(); try engine.start()
    }
    do {
      try await an.start(inputSequence: sound)
      if let file {
        put(["ready": locale.identifier]); if feed.hold { while true { try await Task.sleep(for: .seconds(3600)) } }
        try await play(file)
        out.finish(); try await an.finalizeAndFinishThroughEndOfInput(); await read.value; second.cancel(); exit(0)
      }
      if away { put(["ready": locale.identifier]); while true { try await Task.sleep(for: .seconds(3600)) } }
      try open(); put(["ready": locale.identifier])
      for await _ in NotificationCenter.default.notifications(named: .AVAudioEngineConfigurationChange, object: engine).map({ _ in 0 }) { try open() }
    } catch { stop("device", error.localizedDescription) }
  }
}
