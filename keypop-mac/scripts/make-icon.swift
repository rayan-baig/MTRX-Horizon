// Draws KeyPop's app icon (a keycap with sound waves on a purple-pink tile)
// at every size macOS wants and writes an .iconset folder for iconutil.
// Usage: make-icon <output.iconset>
import CoreGraphics
import Foundation
import ImageIO

func color(_ r: CGFloat, _ g: CGFloat, _ b: CGFloat, _ a: CGFloat = 1) -> CGColor {
    CGColor(srgbRed: r / 255, green: g / 255, blue: b / 255, alpha: a)
}

func drawIcon(size: Int) -> CGImage? {
    let s = CGFloat(size)
    guard let space = CGColorSpace(name: CGColorSpace.sRGB),
          let ctx = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
                              space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
    ctx.clear(CGRect(x: 0, y: 0, width: s, height: s))

    // The tile: macOS icons leave a margin around a rounded square.
    let inset = s * 0.098
    let tile = CGRect(x: inset, y: inset, width: s - 2 * inset, height: s - 2 * inset)
    let tilePath = CGPath(roundedRect: tile, cornerWidth: tile.width * 0.225, cornerHeight: tile.width * 0.225, transform: nil)
    ctx.saveGState()
    ctx.setShadow(offset: CGSize(width: 0, height: -s * 0.012), blur: s * 0.03, color: color(0, 0, 0, 0.35))
    ctx.addPath(tilePath)
    ctx.setFillColor(color(110, 60, 220))
    ctx.fillPath()
    ctx.restoreGState()

    ctx.saveGState()
    ctx.addPath(tilePath)
    ctx.clip()
    if let gradient = CGGradient(colorsSpace: space, colors: [color(255, 94, 170), color(122, 76, 255)] as CFArray,
                                 locations: [0, 1]) {
        ctx.drawLinearGradient(gradient, start: CGPoint(x: tile.minX, y: tile.maxY),
                               end: CGPoint(x: tile.maxX, y: tile.minY), options: [])
    }
    ctx.restoreGState()

    // The keycap: a darker base with a lighter top, slightly below centre.
    let capW = tile.width * 0.5
    let capX = tile.midX - capW / 2 - tile.width * 0.06
    let capY = tile.minY + tile.height * 0.18
    let base = CGRect(x: capX, y: capY, width: capW, height: capW * 0.92)
    ctx.saveGState()
    ctx.setShadow(offset: CGSize(width: 0, height: -s * 0.015), blur: s * 0.035, color: color(40, 10, 90, 0.45))
    ctx.addPath(CGPath(roundedRect: base, cornerWidth: capW * 0.2, cornerHeight: capW * 0.2, transform: nil))
    ctx.setFillColor(color(222, 214, 245))
    ctx.fillPath()
    ctx.restoreGState()
    let top = base.insetBy(dx: capW * 0.11, dy: capW * 0.11).offsetBy(dx: 0, dy: capW * 0.05)
    ctx.addPath(CGPath(roundedRect: top, cornerWidth: capW * 0.14, cornerHeight: capW * 0.14, transform: nil))
    ctx.setFillColor(color(255, 255, 255))
    ctx.fillPath()

    // A little "K" made of strokes on the keycap.
    ctx.setStrokeColor(color(122, 76, 255))
    ctx.setLineWidth(max(1, capW * 0.075))
    ctx.setLineCap(.round)
    ctx.setLineJoin(.round)
    let kx = top.midX - top.width * 0.14
    let ky0 = top.midY - top.height * 0.24
    let ky1 = top.midY + top.height * 0.24
    ctx.move(to: CGPoint(x: kx, y: ky0))
    ctx.addLine(to: CGPoint(x: kx, y: ky1))
    ctx.move(to: CGPoint(x: kx + top.width * 0.3, y: ky1))
    ctx.addLine(to: CGPoint(x: kx + top.width * 0.02, y: top.midY))
    ctx.addLine(to: CGPoint(x: kx + top.width * 0.3, y: ky0))
    ctx.strokePath()

    // Sound waves popping out to the upper right.
    ctx.setStrokeColor(color(255, 255, 255, 0.95))
    let center = CGPoint(x: base.maxX - capW * 0.05, y: base.maxY - capW * 0.05)
    for i in 0..<3 {
        let r = tile.width * (0.1 + CGFloat(i) * 0.07)
        ctx.setLineWidth(max(1, tile.width * 0.035))
        ctx.addArc(center: center, radius: r, startAngle: -.pi * 0.05, endAngle: .pi * 0.55, clockwise: false)
        ctx.strokePath()
    }
    return ctx.makeImage()
}

func writePNG(_ image: CGImage, to url: URL) -> Bool {
    guard let dest = CGImageDestinationCreateWithURL(url as CFURL, "public.png" as CFString, 1, nil) else { return false }
    CGImageDestinationAddImage(dest, image, nil)
    return CGImageDestinationFinalize(dest)
}

let args = CommandLine.arguments
guard args.count == 2 else {
    FileHandle.standardError.write(Data("Usage: make-icon <output.iconset>\n".utf8))
    exit(2)
}
let out = URL(fileURLWithPath: args[1], isDirectory: true)
try? FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)
let sizes: [(name: String, px: Int)] = [
    ("icon_16x16", 16), ("icon_16x16@2x", 32),
    ("icon_32x32", 32), ("icon_32x32@2x", 64),
    ("icon_128x128", 128), ("icon_128x128@2x", 256),
    ("icon_256x256", 256), ("icon_256x256@2x", 512),
    ("icon_512x512", 512), ("icon_512x512@2x", 1024),
]
for entry in sizes {
    guard let image = drawIcon(size: entry.px),
          writePNG(image, to: out.appendingPathComponent("\(entry.name).png")) else {
        FileHandle.standardError.write(Data("Could not draw \(entry.name)\n".utf8))
        exit(1)
    }
}
print("Wrote \(sizes.count) icon images to \(out.path)")
