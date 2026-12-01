// Draws Foyer's app icon: an open doorway (warm light spilling out) on a charcoal tile.
// swift tools/make-icon.swift build/icon.iconset
import AppKit

let out = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "build/icon.iconset"
try? FileManager.default.createDirectory(atPath: out, withIntermediateDirectories: true)

func draw(_ s: CGFloat) -> NSImage {
  let img = NSImage(size: NSSize(width: s, height: s))
  img.lockFocus()
  let inset = s * 0.09
  let tile = NSRect(x: inset, y: inset, width: s - inset * 2, height: s - inset * 2)
  NSColor(calibratedRed: 0.09, green: 0.10, blue: 0.115, alpha: 1).setFill()
  NSBezierPath(roundedRect: tile, xRadius: s * 0.19, yRadius: s * 0.19).fill()

  // door frame
  let w = tile.width * 0.44, hgt = tile.height * 0.60
  let door = NSRect(x: tile.midX - w / 2, y: tile.minY + tile.height * 0.17, width: w, height: hgt)
  let amber = NSColor(calibratedRed: 0.94, green: 0.71, blue: 0.24, alpha: 1)
  amber.setFill()
  let arch = NSBezierPath()
  arch.move(to: NSPoint(x: door.minX, y: door.minY))
  arch.line(to: NSPoint(x: door.minX, y: door.maxY - w / 2))
  arch.appendArc(withCenter: NSPoint(x: door.midX, y: door.maxY - w / 2), radius: w / 2, startAngle: 180, endAngle: 0, clockwise: true)
  arch.line(to: NSPoint(x: door.maxX, y: door.minY))
  arch.close()
  arch.fill()

  // light on the floor
  let floor = NSBezierPath()
  floor.move(to: NSPoint(x: door.minX, y: door.minY))
  floor.line(to: NSPoint(x: door.maxX, y: door.minY))
  floor.line(to: NSPoint(x: door.maxX + w * 0.42, y: tile.minY + tile.height * 0.06))
  floor.line(to: NSPoint(x: door.minX - w * 0.42, y: tile.minY + tile.height * 0.06))
  floor.close()
  amber.withAlphaComponent(0.28).setFill()
  floor.fill()

  // open door leaf
  let leaf = NSBezierPath()
  leaf.move(to: NSPoint(x: door.minX, y: door.minY))
  leaf.line(to: NSPoint(x: door.minX, y: door.maxY - w * 0.5))
  leaf.line(to: NSPoint(x: door.minX + w * 0.38, y: door.maxY - w * 0.32))
  leaf.line(to: NSPoint(x: door.minX + w * 0.38, y: door.minY - w * 0.12))
  leaf.close()
  NSColor(calibratedRed: 0.20, green: 0.22, blue: 0.25, alpha: 1).setFill()
  leaf.fill()
  img.unlockFocus()
  return img
}

for (name, px) in [("16x16", 16), ("16x16@2x", 32), ("32x32", 32), ("32x32@2x", 64), ("128x128", 128), ("128x128@2x", 256), ("256x256", 256), ("256x256@2x", 512), ("512x512", 512), ("512x512@2x", 1024)] {
  let img = draw(CGFloat(px))
  let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: px, pixelsHigh: px, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
  rep.size = NSSize(width: px, height: px)
  NSGraphicsContext.saveGraphicsState()
  NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
  img.draw(in: NSRect(x: 0, y: 0, width: px, height: px))
  NSGraphicsContext.restoreGraphicsState()
  try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "\(out)/icon_\(name).png"))
}
