package com.teamup.teamup.model.service

import org.apache.poi.hssf.usermodel.HSSFWorkbook
import org.apache.poi.ss.usermodel.Workbook
import org.apache.poi.xssf.usermodel.XSSFWorkbook
import org.junit.jupiter.api.Test
import java.io.ByteArrayOutputStream
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class RecordSheetTextExtractorTest {
    private val extractor = RecordSheetTextExtractor()

    private fun bytes(workbook: Workbook): ByteArray = workbook.use { ByteArrayOutputStream().also(it::write).toByteArray() }

    @Test
    fun `reads sheet names, cell values and cached formula results`() {
        val workbook = XSSFWorkbook()
        val sheet = workbook.createSheet("1쿼터")
        sheet.createRow(0).apply { createCell(0).setCellValue("이름"); createCell(1).setCellValue("득점"); createCell(2).setCellValue("리바운드") }
        sheet.createRow(1).apply { createCell(0).setCellValue("민수"); createCell(1).setCellValue(12.0); createCell(2).setCellValue(7.0) }
        sheet.createRow(3).apply { createCell(0).setCellValue("합계"); createCell(1).cellFormula = "SUM(B2:B2)" }
        workbook.creationHelper.createFormulaEvaluator().evaluateAll()

        val result = extractor.extract(bytes(workbook))

        assertFalse(result.truncated)
        assertEquals("## 시트: 1쿼터\n이름\t득점\t리바운드\n민수\t12\t7\n합계\t12", result.text)
    }

    @Test
    fun `reports truncation beyond the row, column and sheet limits`() {
        val workbook = XSSFWorkbook()
        val sheet = workbook.createSheet("기록")
        repeat(RecordSheetTextExtractor.MAX_ROWS + 5) { sheet.createRow(it).createCell(0).setCellValue("행 $it") }
        val result = extractor.extract(bytes(workbook))
        assertTrue(result.truncated)
        assertEquals(RecordSheetTextExtractor.MAX_ROWS, result.text.lines().count { it.startsWith("행 ") })

        val wide = XSSFWorkbook().apply { createSheet("넓음").createRow(0).createCell(40).setCellValue("끝") }
        assertTrue(extractor.extract(bytes(wide)).truncated)

        val many = XSSFWorkbook().apply { repeat(RecordSheetTextExtractor.MAX_SHEETS + 1) { createSheet("시트$it") } }
        assertTrue(extractor.extract(bytes(many)).truncated)
    }

    @Test
    fun `reads legacy xls workbooks`() {
        val workbook = HSSFWorkbook()
        workbook.createSheet("기록").createRow(0).createCell(0).setCellValue("지훈 3점슛 4개")
        assertEquals("## 시트: 기록\n지훈 3점슛 4개", extractor.extract(bytes(workbook)).text)
    }
}
