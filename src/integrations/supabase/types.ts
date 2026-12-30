Functions: {
  configure_results_series: {
    Args: {
      p_bands: Json
      p_min: number
      p_pass: number
      p_series: number
      p_weight: number
    }
    Returns: undefined
  }
  get_participation_certificate: {
    Args: { p_code: string }
    Returns: {
      exam_date: string
      issue_date: string
      reference_id: string
      school_name: string
      series_number: number
      student_name: string
    }[]
  }
  get_public_participation: {
    Args: Record<PropertyKey, never>
    Returns: {
      confirmed_by: string
      confirmed_date: string
      created_at: string
      id: string
      number_of_students: number
      school_id: string
      series_number: number
    }[]
  }
  get_public_payment_status: {
    Args: { _series: number }
    Returns: {
      school_id: string
      series_number: number
      status: string
    }[]
  }
  get_public_schools: {
    Args: Record<PropertyKey, never>
    Returns: {
      created_at: string
      district: string
      id: string
      region: string
      school_name: string
    }[]
  }
  get_published_results_summary: {
    Args: { p_series: number }
    Returns: Json
  }
  get_published_school_candidates: {
    Args: { p_page?: number; p_school: string; p_series: number }
    Returns: Json
  }
  get_results_workspace: {
    Args: {
      p_page?: number
      p_school?: string
      p_search?: string
      p_series: number
      p_size?: number
      p_status?: string
    }
    Returns: Json
  }
  has_role: {
    Args: {
      _role: Database["public"]["Enums"]["app_role"]
      _user_id: string
    }
    Returns: boolean
  }
  issue_participation_certificate: {
    Args: {
      p_exam_date: string
      p_name: string
      p_school: string
      p_series: number
    }
    Returns: string
  }
  issue_results_workbook: {
    Args: { p_count?: number; p_school: string; p_series: number }
    Returns: Json
  }
  publish_results_series: {
    Args: { p_reopen?: boolean; p_series: number }
    Returns: undefined
  }
  results_calculated_rows: {
    Args: { p_series: number }
    Returns: {
      average: number
      candidate_ref: string
      geo1: number
      geo2: number
      grade: string
      id: string
      points: number
      position: number
      region: string
      revision: number
      school_id: string
      school_name: string
      sex: string
      status: string
      student_name: string
      submission_id: string
      total: number
    }[]
  }
  results_require_admin: {
    Args: Record<PropertyKey, never>
    Returns: undefined
  }
  review_results_submission: {
    Args: { p_id: string; p_note?: string; p_status: string }
    Returns: undefined
  }
  revoke_participation_certificate: {
    Args: { p_id: string }
    Returns: undefined
  }
  submissions_open: {
    Args: Record<PropertyKey, never>
    Returns: boolean
  }
  submit_results_workbook: {
    Args: {
      p_email?: string
      p_file_name?: string
      p_file_path?: string
      p_notes?: string
      p_phone: string
      p_rows: Json
      p_school: string
      p_series: number
      p_teacher: string
      p_workbook: string
    }
    Returns: Json
  }
}
