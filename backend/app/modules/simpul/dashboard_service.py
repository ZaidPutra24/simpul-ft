from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy import case, func, literal_column, select
from sqlalchemy.orm import Session

from app.core.authorization import current_user_roles
from app.modules.auth.enums import RoleCode
from app.modules.auth.models import User
from app.modules.simpul.models import Feedback, Report, ReportCategory

SENSITIVE_MIN = 5
FOLLOWED_UP_STATUSES = (
    "diverifikasi",
    "ditolak",
    "ditugaskan",
    "dalam_penanganan",
    "menunggu_pelapor",
    "selesai",
    "ditutup",
)


@dataclass
class _CategoryCount:
    code: str
    name: str
    is_sensitive: bool
    count: int


class DashboardService:
    def __init__(self, session: Session) -> None:
        self.session = session

    def _assert_role(self, user: User) -> None:
        roles = set(current_user_roles(user, self.session))
        allowed = {
            RoleCode.ADMIN_SIMPUL.value,
            RoleCode.SATGAS_PPKPT.value,
            RoleCode.PIMPINAN.value,
            RoleCode.AUDITOR.value,
            RoleCode.SUPER_ADMIN.value,
        }
        if not roles.intersection(allowed):
            from fastapi import HTTPException, status

            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak.")

    def _sensitive_total(self, category_counts: list[_CategoryCount]) -> int:
        return sum(c.count for c in category_counts if c.is_sensitive)

    def _suppress_sensitive(self, category_counts: list[_CategoryCount]) -> bool:
        total_sensitive = self._sensitive_total(category_counts)
        # sembunyikan angka di bawah 5 (termasuk lewat selisih total)
        return total_sensitive < SENSITIVE_MIN

    def build(self, *, user: User) -> dict:
        self._assert_role(user)

        # per-category counts
        cat_rows = self.session.execute(
            select(
                ReportCategory.code,
                ReportCategory.name,
                ReportCategory.is_sensitive,
                func.count(Report.id),
            )
            .select_from(ReportCategory)
            .outerjoin(Report, Report.category_id == ReportCategory.id)
            .group_by(
                ReportCategory.id,
                ReportCategory.code,
                ReportCategory.name,
                ReportCategory.is_sensitive,
            )
            .order_by(ReportCategory.name.asc())
        ).all()
        category_counts = [
            _CategoryCount(code=row[0], name=row[1], is_sensitive=bool(row[2]), count=int(row[3]))
            for row in cat_rows
        ]

        suppress = self._suppress_sensitive(category_counts)
        sensitive_total = self._sensitive_total(category_counts)
        non_sensitive_total = sum(c.count for c in category_counts if not c.is_sensitive)
        total_all = sensitive_total + non_sensitive_total

        by_category = []
        for c in category_counts:
            if c.is_sensitive:
                continue
            by_category.append(
                {
                    "category_code": c.code,
                    "category_name": c.name,
                    "is_sensitive": False,
                    "count": c.count,
                    "suppressed": False,
                }
            )
        by_category.append(
            {
                "category_code": "SENSITIVE_AGGREGATE",
                "category_name": "Kategori Sensitif (gabungan)",
                "is_sensitive": True,
                "count": None if suppress else sensitive_total,
                "suppressed": suppress,
            }
        )

        # by status (global) - suppress when it would leak sensitive bucket
        status_rows = self.session.execute(
            select(Report.status, func.count(Report.id))
            .group_by(Report.status)
            .order_by(Report.status.asc())
        ).all()
        by_status = []
        if suppress:
            by_status = [
                {"status": str(row[0]), "count": None, "suppressed": True} for row in status_rows
            ]
        else:
            by_status = [
                {"status": str(row[0]), "count": int(row[1]), "suppressed": False}
                for row in status_rows
            ]

        # averages (hours)
        avg_response = self.session.scalar(
            select(
                func.avg(
                    func.timestampdiff(
                        literal_column("HOUR"), Report.created_at, Report.first_response_at
                    )
                )
            ).where(Report.first_response_at.is_not(None))
        )
        avg_resolution = self.session.scalar(
            select(
                func.avg(
                    func.timestampdiff(literal_column("HOUR"), Report.created_at, Report.closed_at)
                )
            ).where(Report.closed_at.is_not(None))
        )

        # followed up percent
        followed_up = self.session.scalar(
            select(func.count(Report.id)).where(Report.status.in_(FOLLOWED_UP_STATUSES))
        )
        followed_up_count = int(followed_up or 0)
        followed_up_percent = (followed_up_count / total_all * 100) if total_all else 0.0

        # satisfaction
        sat_avg = self.session.scalar(
            select(func.avg(Feedback.rating)).where(Feedback.service == "simpul_report")
        )
        sat_count = self.session.scalar(
            select(func.count(Feedback.id)).where(Feedback.service == "simpul_report")
        )

        # trends monthly
        month_expr = func.date_format(Report.created_at, "%Y-%m")
        monthly_rows = self.session.execute(
            select(month_expr.label("period"), func.count(Report.id))
            .group_by(month_expr)
            .order_by(month_expr.asc())
        ).all()
        semester_expr = func.concat(
            func.year(Report.created_at),
            "-",
            case((func.month(Report.created_at) <= 6, "1"), else_="2"),
        )
        semester_rows = self.session.execute(
            select(semester_expr.label("period"), func.count(Report.id))
            .group_by(semester_expr)
            .order_by(semester_expr.asc())
        ).all()

        def _trend(rows: list) -> list[dict]:
            if suppress:
                return [{"period": str(row[0]), "count": None, "suppressed": True} for row in rows]
            return [
                {"period": str(row[0]), "count": int(row[1]), "suppressed": False} for row in rows
            ]

        return {
            "total_reports": None if suppress else total_all,
            "total_suppressed": suppress,
            "by_category": by_category,
            "by_status": by_status,
            "avg_response_hours": float(avg_response)
            if avg_response is not None and not suppress
            else None,
            "avg_resolution_hours": float(avg_resolution)
            if avg_resolution is not None and not suppress
            else None,
            "followed_up_percent": None if suppress else round(followed_up_percent, 2),
            "satisfaction_avg": float(sat_avg) if sat_avg is not None else None,
            "satisfaction_count": None if suppress else int(sat_count or 0),
            "satisfaction_suppressed": suppress,
            "trend_monthly": _trend(monthly_rows),
            "trend_semester": _trend(semester_rows),
        }

    def to_csv(self, data: dict) -> str:
        lines: list[str] = []
        lines.append("section,key,value,suppressed")
        lines.append(f"summary,total_reports,{data['total_reports']},{data['total_suppressed']}")
        lines.append(
            f"summary,avg_response_hours,{data['avg_response_hours']},{data['total_suppressed']}"
        )
        lines.append(
            f"summary,avg_resolution_hours,{data['avg_resolution_hours']},{data['total_suppressed']}"
        )
        lines.append(
            f"summary,followed_up_percent,{data['followed_up_percent']},{data['total_suppressed']}"
        )
        sat_supp = data.get("satisfaction_suppressed", False)
        lines.append(f"summary,satisfaction_avg,{data['satisfaction_avg']},{sat_supp}")
        lines.append(f"summary,satisfaction_count,{data['satisfaction_count']},{sat_supp}")
        for row in data["by_category"]:
            lines.append(f"by_category,{row['category_code']},{row['count']},{row['suppressed']}")
        for row in data["by_status"]:
            lines.append(f"by_status,{row['status']},{row['count']},{row['suppressed']}")
        for row in data["trend_monthly"]:
            lines.append(f"trend_monthly,{row['period']},{row['count']},{row['suppressed']}")
        for row in data["trend_semester"]:
            lines.append(f"trend_semester,{row['period']},{row['count']},{row['suppressed']}")
        return "\n".join(lines) + "\n"
