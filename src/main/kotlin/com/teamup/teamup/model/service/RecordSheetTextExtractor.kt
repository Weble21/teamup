package com.teamup.teamup.model.service

import org.apache.poi.ss.usermodel.DataFormatter
import org.apache.poi.ss.usermodel.WorkbookFactory
import org.springframework.stereotype.Component
import java.io.ByteArrayInputStream

data class RecordSheetText(val text: String, val truncated: Boolean)

/**
 * Converts a stored Excel record sheet to tab-separated cell values for AI analysis.
 * Formulas use their cached results; macros are never executed. Limits match the browser preview.
 */
@Component
class RecordSheetTextExtractor {
    fun extract(contents: ByteArray): RecordSheetText {
        val formatter = DataFormatter()
        var truncated = false
        val output = StringBuilder()
        WorkbookFactory.create(ByteArrayInputStream(contents), null as String?).use { workbook ->
            if (workbook.numberOfSheets > MAX_SHEETS) truncated = true
            for (sheetIndex in 0 until minOf(workbook.numberOfSheets, MAX_SHEETS)) {
                val sheet = workbook.getSheetAt(sheetIndex)
                output.append("## 시트: ").append(workbook.getSheetName(sheetIndex)).append('\n')
                var rowsWritten = 0
                for (row in sheet) {
                    if (rowsWritten == MAX_ROWS) { truncated = true; break }
                    if (row.lastCellNum > MAX_COLUMNS) truncated = true
                    val cells = (0 until minOf(row.lastCellNum.toInt().coerceAtLeast(0), MAX_COLUMNS)).map { column ->
                        row.getCell(column)?.let { cell ->
                            runCatching {
                                if (cell.cellType == org.apache.poi.ss.usermodel.CellType.FORMULA) cachedValue(cell, formatter)
                                else formatter.formatCellValue(cell)
                            }.getOrDefault("")
                        }.orEmpty().replace('\t', ' ').replace('\n', ' ').trim()
                    }
                    if (cells.all { it.isEmpty() }) continue
                    output.append(cells.joinToString("\t").trimEnd()).append('\n')
                    rowsWritten++
                }
                output.append('\n')
            }
        }
        return RecordSheetText(output.toString().trim(), truncated)
    }

    private fun cachedValue(cell: org.apache.poi.ss.usermodel.Cell, formatter: DataFormatter): String =
        when (cell.cachedFormulaResultType) {
            org.apache.poi.ss.usermodel.CellType.NUMERIC -> formatter.formatRawCellContents(
                cell.numericCellValue, cell.cellStyle.dataFormat.toInt(), cell.cellStyle.dataFormatString,
            )
            org.apache.poi.ss.usermodel.CellType.STRING -> cell.stringCellValue
            org.apache.poi.ss.usermodel.CellType.BOOLEAN -> cell.booleanCellValue.toString()
            else -> ""
        }

    companion object {
        const val MAX_SHEETS = 10
        const val MAX_ROWS = 200
        const val MAX_COLUMNS = 32
    }
}
