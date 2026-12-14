class ProviderError(Exception):
    """数据源返回异常内容（HTML、表头不符、非数值、限流等）。"""
