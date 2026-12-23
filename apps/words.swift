// Turns speech into words with their times, using the recognition built into macOS 26. It runs on this Mac and downloads nothing.
//   words                   prints the languages that are ready to use
//   words <file.wav> en-US  prints [[start, end, "text"], ...]
import AVFoundation
import Foundation
import Speech

@main struct Words {
  static func main() async {
    do {
      let args = CommandLine.arguments
      guard SpeechTranscriber.isAvailable else { exit(3) }
      let ready = await SpeechTranscriber.installedLocales.map { $0.identifier(.bcp47) }.sorted()
      if args.count < 3 { return try show(["langs": ready]) }
      guard ready.contains(args[2]) else { exit(3) }

      let listener = SpeechTranscriber(locale: Locale(identifier: args[2]), transcriptionOptions: [], reportingOptions: [], attributeOptions: [.audioTimeRange])
      let analyzer = SpeechAnalyzer(modules: [listener])
      let file = try AVAudioFile(forReading: URL(fileURLWithPath: args[1]))
      let found = Task {
        var all: [[Any]] = []
        for try await result in listener.results {
          var first = true
          for run in result.text.runs {
            guard let time = run.audioTimeRange else { continue }
            // a space in front marks where a new word starts, so "don" and "'t" can be put back together
            all.append([time.start.seconds, time.end.seconds, (first ? " " : "") + String(result.text[run.range].characters)])
            first = false
          }
        }
        return all
      }
      if let last = try await analyzer.analyzeSequence(from: file) {
        try await analyzer.finalizeAndFinish(through: last)
      } else {
        await analyzer.cancelAndFinishNow()
      }
      try show(try await found.value)
    } catch {
      FileHandle.standardError.write(Data("\(error)\n".utf8))
      exit(1)
    }
  }
  static func show(_ value: Any) throws {
    FileHandle.standardOutput.write(try JSONSerialization.data(withJSONObject: value))
  }
}
