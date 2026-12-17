import java.io.BufferedOutputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardOpenOption;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.CRC32;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import java.util.zip.ZipOutputStream;

/** Generates data-only package markers in a fresh staging directory. */
public final class Marker {
    private static final String MANIFEST = "AndroidManifest.xml";
    private static final String RESOURCES = "resources.arsc";
    private static final int LIMIT = 220;
    private static final Pattern RULE = Pattern.compile("[ \\t]*([A-Za-z0-9_.]{1," + LIMIT
            + "})[ \\t]+(app|game)[ \\t]*");

    private static Map<String, String> rules(Path file) throws IOException {
        Map<String, String> result = new LinkedHashMap<>();
        Set<String> names = new HashSet<>();
        int lineNumber = 0;
        for (String line : Files.readAllLines(file, StandardCharsets.US_ASCII)) {
            lineNumber++;
            if (line.matches("[ \\t]*")) continue;
            Matcher fields = RULE.matcher(line);
            if (!fields.matches()) throw new IllegalArgumentException("Invalid rule on line " + lineNumber);
            String name = fields.group(1);
            String key = name.toLowerCase(Locale.ROOT);
            if (!name.matches("[A-Za-z]\\w*(?:\\.[A-Za-z]\\w*)+")
                    || key.startsWith("android.") || key.startsWith("com.android.")
                    || !names.add(key)) {
                throw new IllegalArgumentException("Invalid or duplicate rule on line " + lineNumber);
            }
            result.put(name, fields.group(2));
        }
        return result;
    }

    private static byte[] read(ZipFile apk, String name) throws IOException {
        ZipEntry entry = apk.getEntry(name);
        if (entry == null || entry.getSize() < 1 || entry.getSize() > 65536)
            throw new IOException("Invalid template entry " + name);
        byte[] data = new byte[(int) entry.getSize()];
        try (DataInputStream stream = new DataInputStream(apk.getInputStream(entry))) {
            stream.readFully(data);
        }
        CRC32 crc = new CRC32();
        crc.update(data);
        if (entry.getCrc() != crc.getValue()) throw new IOException("Corrupt template " + name);
        return data;
    }

    // Locate the entire placeholder in the compiled XML's UTF-16 string pool.
    // Keeping its allocated space intact preserves every subsequent string offset.
    private static int slot(byte[] xml) throws IOException {
        ByteBuffer data = ByteBuffer.wrap(xml).order(ByteOrder.LITTLE_ENDIAN);
        if (xml.length < 36 || xml.length % 4 != 0 || data.getInt(0) != 0x00080003
                || data.getInt(4) != xml.length || data.getInt(8) != 0x001c0001
                || data.getInt(20) != 0 || (data.getInt(24) & 0x100) != 0)
            throw new IOException("Expected compiled XML with a UTF-16 string pool");
        int count = data.getInt(16);
        int start = 8 + data.getInt(28);
        int end = 8 + data.getInt(12);
        if (count <= 0 || count > (xml.length - 36) / 4 || start < 36 + 4 * count
                || start >= end || end > xml.length)
            throw new IOException("Invalid string pool");
        StringBuilder placeholder = new StringBuilder("local.pico.");
        while (placeholder.length() < LIMIT) placeholder.append('z');
        int found = -1;
        for (int i = 0; i < count; i++) {
            int offset = start + data.getInt(36 + i * 4);
            if (offset < start || offset > end - 2) throw new IOException("Invalid string offset");
            if (data.getShort(offset) != LIMIT || offset + 4 + LIMIT * 2 > end) continue;
            if (!placeholder.toString().equals(new String(xml, offset + 2, LIMIT * 2,
                    StandardCharsets.UTF_16LE))) continue;
            if (found != -1 || data.getShort(offset + 2 + LIMIT * 2) != 0)
                throw new IOException("Invalid package placeholder");
            found = offset;
        }
        if (found == -1) throw new IOException("Missing package placeholder");
        return found;
    }

    private static void store(ZipOutputStream out, String name, byte[] data) throws IOException {
        ZipEntry entry = new ZipEntry(name);
        entry.setTime(946684800000L);
        entry.setMethod(ZipEntry.STORED);
        entry.setSize(data.length);
        entry.setCompressedSize(data.length);
        CRC32 crc = new CRC32();
        crc.update(data);
        entry.setCrc(crc.getValue());
        // 30-byte local header + 19-byte manifest name + 7-byte Android alignment
        // field = 56. The following resources.arsc header and name total 44 bytes.
        if (MANIFEST.equals(name))
            entry.setExtra(new byte[] {0x35, (byte) 0xd9, 3, 0, 4, 0, 0});
        out.putNextEntry(entry);
        out.write(data);
        out.closeEntry();
    }

    public static void main(String[] args) throws IOException {
        if (args.length != 3) throw new IllegalArgumentException("Marker TEMPLATE RULES STAGING");
        Map<String, String> mappings = rules(Paths.get(args[1]));
        Path staging = Paths.get(args[2]);
        for (String category : new String[] {"app", "game"}) {
            Path dir = staging.resolve(category);
            if (!Files.isDirectory(dir, LinkOption.NOFOLLOW_LINKS))
                throw new IOException("Missing staging directory " + category);
            try (DirectoryStream<Path> items = Files.newDirectoryStream(dir)) {
                if (items.iterator().hasNext()) throw new IOException("Expected empty staging directory");
            }
        }
        byte[] manifest;
        byte[] resources;
        try (ZipFile apk = new ZipFile(args[0])) {
            if (apk.size() != 2) throw new IOException("Unexpected template contents");
            manifest = read(apk, MANIFEST);
            resources = read(apk, RESOURCES);
        }
        int offset = slot(manifest);
        for (Map.Entry<String, String> rule : mappings.entrySet()) {
            String name = rule.getKey();
            Arrays.fill(manifest, offset, offset + 4 + LIMIT * 2, (byte) 0);
            manifest[offset] = (byte) name.length(); // LIMIT < 256, high byte is zero.
            byte[] encoded = name.getBytes(StandardCharsets.UTF_16LE);
            System.arraycopy(encoded, 0, manifest, offset + 2, encoded.length);
            Path output = staging.resolve(rule.getValue()).resolve(name + ".pico");
            try (ZipOutputStream zip = new ZipOutputStream(new BufferedOutputStream(
                    Files.newOutputStream(output, StandardOpenOption.CREATE_NEW)))) {
                store(zip, MANIFEST, manifest);
                store(zip, RESOURCES, resources);
            }
        }
    }
}
