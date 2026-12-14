package dev.relyra;

import org.apache.pdfbox.pdmodel.*;
import org.apache.pdfbox.pdmodel.font.*;
import org.apache.commons.csv.*;
import java.util.*;
import java.io.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
class Reports {
    final Intelligence intel;
    Reports(Intelligence intel){this.intel=intel;}

    @GetMapping(value="/report.csv",produces="text/csv")
    byte[] csv(@RequestParam long release) throws IOException {
        var out=new StringWriter();
        try(var csv=new CSVPrinter(out,CSVFormat.DEFAULT)){
            csv.printRecord("time","revision","candidate %","requests","errors","total ms","stable requests","decision");
            for(var row:intel.db.queryForList("select * from observations where release_id=? order by id",release))
                csv.printRecord(row.get("at"),row.get("revision"),row.get("weight"),row.get("samples"),
                    row.get("errors"),row.get("millis"),row.get("baseline"),row.get("decision"));
        }
        return out.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8);
    }
    @GetMapping(value="/report.pdf",produces="application/pdf")
    byte[] pdf(@RequestParam long release) throws IOException {
        var info=intel.db.queryForMap("select * from releases where id=?",release);
        var lines=new ArrayList<String>();
        lines.add("RELYRA    /    RELEASE PASSPORT    #"+release);
        lines.add("");
        for(var field:info.entrySet()) lines.add(field.getKey().toUpperCase(Locale.ROOT)+"    "+field.getValue());
        lines.add("");
        lines.add("DECISION AND INCIDENT HISTORY");
        for(var row:intel.db.queryForList("select * from journal where release_id=? order by id",release)){
            lines.add(row.get("created")+"    "+row.get("state")+"    "+row.get("weight")+"%");
            lines.add("  "+row.get("reason"));
        }
        var wrapped=new ArrayList<String>();
        for(String line:lines) wrapped.addAll(Arrays.asList(line.replaceAll("[^ -~]"," ").split("(?<=\\G.{84})")));
        try(var doc=new PDDocument();var bytes=new ByteArrayOutputStream()){
            var font=new PDType1Font(Standard14Fonts.FontName.COURIER);
            for(int i=0;i<wrapped.size();i+=44){
                var page=new PDPage();
                doc.addPage(page);
                try(var canvas=new PDPageContentStream(doc,page)){
                    canvas.beginText();canvas.setFont(font,10);canvas.setLeading(16);canvas.newLineAtOffset(44,740);
                    for(String line:wrapped.subList(i,Math.min(i+44,wrapped.size()))){canvas.showText(line);canvas.newLine();}
                    canvas.endText();
                }
            }
            doc.save(bytes);return bytes.toByteArray();
        }
    }
}
